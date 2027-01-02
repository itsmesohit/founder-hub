using System;
using System.IO;
using System.Security.Principal;
using System.Runtime.InteropServices;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using FlaUI.UIA3;
using FlaUI.Core.Definitions;

[assembly: DefaultDllImportSearchPaths(DllImportSearchPath.System32)]

// No keyboard injection, shell, remote listener or user-selected target.
// Runs as the logged-on standard user. Only this process's disposable editor is controllable.
namespace FounderOperator;
static class Program {
    [StructLayout(LayoutKind.Sequential)]
    struct JobLimits {
        public long UserTime, JobTime;
        public uint Flags;
        public UIntPtr Minimum, Maximum;
        public uint Active;
        public UIntPtr Affinity;
        public uint Priority, Scheduling;
    }
    [DllImport("kernel32.dll",CharSet=CharSet.Unicode)] static extern IntPtr CreateJobObject(IntPtr attributes,string? name);
    [DllImport("kernel32.dll")] static extern bool SetInformationJobObject(IntPtr job,int kind,ref JobLimits limits,int size);
    [DllImport("kernel32.dll")] static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);
    [DllImport("kernel32.dll")] static extern IntPtr GetCurrentProcess();
    static IntPtr currentJob;
    static bool LimitProcesses(){
        // Hold this handle until exit. Any attempt to spawn a second process fails.
        currentJob=CreateJobObject(IntPtr.Zero,null);
        var limits=new JobLimits {Flags=8,Active=1};
        return currentJob!=IntPtr.Zero && SetInformationJobObject(currentJob,2,ref limits,Marshal.SizeOf<JobLimits>())
            && AssignProcessToJobObject(currentJob,GetCurrentProcess());
    }
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hwnd, out uint process);
    [DllImport("user32.dll")] static extern bool GetLastInputInfo(ref LastInput i);
    [StructLayout(LayoutKind.Sequential)] struct LastInput { public uint Size, Time; }
    static uint Last() {
        var i = new LastInput {Size = (uint)Marshal.SizeOf<LastInput>()};
        if (!GetLastInputInfo(ref i)) throw new InvalidOperationException();
        return i.Time;
    }
    static bool Admin() => new WindowsPrincipal(WindowsIdentity.GetCurrent()).IsInRole(WindowsBuiltInRole.Administrator);
    [STAThread] static int Main(string[] args) {
        if (args.Length != 1 || args[0] is not ("inventory" or "editor-check") ||
            Admin() || !Environment.UserInteractive || !NativeTrust.Check() || !LimitProcesses()) {
            Console.Error.WriteLine("Stopped before work. Check the signed build, user and session.");
            return 3;
        }
        if (args[0]=="inventory") {
            Console.WriteLine("Standard user. Free MB " + new DriveInfo(Path.GetPathRoot(Environment.CurrentDirectory)!).AvailableFreeSpace / 1048576);
            return 0;
        }
        
        ApplicationConfiguration.Initialize();
        using var form = new Form {Text="Founder Hub • Attended editor check",Width=620,Height=300,KeyPreview=true};
        var text = new TextBox {Name="Scratch",AccessibleName="Synthetic text",Multiline=true,Dock=DockStyle.Fill};
        var stop = new Button {Text="STOP · Esc",Dock=DockStyle.Bottom,Height=56};
        var start = new Button {Text="Start 15 second test · Any input or focus change stops",Dock=DockStyle.Top,Height=56};
        form.Controls.AddRange(new Control[]{text,stop,start});
        using var cancel = new CancellationTokenSource(TimeSpan.FromSeconds(25));
        using var watchdog = new System.Threading.Timer(_=>Environment.Exit(4),null,28000,Timeout.Infinite);
        var result=4;
        void Halt(){cancel.Cancel();form.Close();}
        form.Deactivate+=(_,_)=>Halt();
        form.FormClosing+=(_,_)=>cancel.Cancel();
        form.KeyDown+=(_,_)=>Halt();
        stop.Click+=(_,_)=>Halt();
        Microsoft.Win32.SystemEvents.SessionSwitch+=(_,_)=>cancel.Cancel();
        using var tick = new System.Windows.Forms.Timer { Interval=100 };
        tick.Tick+=(_,_)=>{ if(cancel.IsCancellationRequested) Halt(); };
        tick.Start();
        start.Click+=async (_,_)=>{
            start.Enabled=false;
            start.Text="RUNNING · Synthetic file only · Esc or move mouse to stop";
            var hwnd=form.Handle;
            // Any geometry change during the attended check invalidates its target.
            form.DpiChanged+=(_,_)=>cancel.Cancel();
            form.LocationChanged+=(_,_)=>cancel.Cancel();
            form.SizeChanged+=(_,_)=>cancel.Cancel();
            Microsoft.Win32.SystemEvents.DisplaySettingsChanged+=(_,_)=>cancel.Cancel();
            var token=cancel.Token;
            cancel.CancelAfter(15000);
            try {
                var stamp=Last();
                void Guard(){
                    token.ThrowIfCancellationRequested();
                    if (GetForegroundWindow()!=hwnd || GetWindowThreadProcessId(hwnd,out var pid)==0 ||
                        pid!=Environment.ProcessId || Admin() || Last()!=stamp) throw new OperationCanceledException();
                }
                await Task.Run(async ()=>{
                    using var uia=new UIA3Automation();
                    var root=uia.FromHandle(hwnd);
                    var found=root.FindAllChildren(cf=>cf.ByAutomationId("Scratch").And(cf.ByControlType(ControlType.Edit)));
                    if(found.Length!=1 || found[0].Properties.IsPassword.Value || found[0].Properties.ProcessId.Value!=Environment.ProcessId)
                        throw new OperationCanceledException();
                    var value=found[0].Patterns.Value.Pattern;
                    string sample="Synthetic round 42";
                    await Task.Delay(800,token);
                    Guard(); value.SetValue(sample);
                    Guard(); if(value.Value.Value!=sample)throw new IOException();
                    Guard();
                    var path=Path.Combine(Environment.CurrentDirectory,"fh-check-"+Guid.NewGuid().ToString("N")+".txt");
                    using var file=new FileStream(path,FileMode.CreateNew,FileAccess.ReadWrite,FileShare.Read,4096,FileOptions.DeleteOnClose);
                    Guard();
                    var bytes=System.Text.Encoding.UTF8.GetBytes(sample);
                    file.Write(bytes);file.Flush(true);
                    Guard();value.SetValue("");
                    Guard();if(value.Value.Value!="")throw new IOException();
                    using var reader=new StreamReader(new FileStream(path,FileMode.Open,FileAccess.Read,FileShare.ReadWrite|FileShare.Delete));
                    var saved=reader.ReadToEnd();
                    if(saved!=sample)throw new IOException();
                    Guard();value.SetValue(saved);
                    Guard();if(value.Value.Value!=sample)throw new IOException();
                    reader.Dispose();
                    file.Dispose();
                    if(File.Exists(path))throw new IOException();
                    Guard();
                },token);
                if(!token.IsCancellationRequested){Console.WriteLine("Synthetic text saved and reopened. Temporary file removed.");result=0;}
            }catch(Exception){result=4;}
            finally{if(!form.IsDisposed)form.Close();}
        };
        Application.Run(form);
        return result;
    }
}
