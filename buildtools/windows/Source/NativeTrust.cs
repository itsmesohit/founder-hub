using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;

namespace FounderOperator;

// Interop layout for a 64-bit process. Trust only the current executable,
// with no prompts, downloads or permissive fallback on an unknown result.
internal static class NativeTrust {
    [StructLayout(LayoutKind.Sequential)]
    internal struct FileInfo {
        public uint Size;
        public IntPtr FilePath, FileHandle, KnownSubject;
    }
    [StructLayout(LayoutKind.Sequential)]
    internal struct TrustData {
        public uint Size;
        public IntPtr PolicyCallback, Client;
        public uint Ui, Revocation, SubjectType;
        public IntPtr Subject;
        public uint StateAction;
        public IntPtr State, Reference;
        public uint Flags, UiContext;
        public IntPtr SignatureSettings;
    }
    [DllImport("wintrust.dll", ExactSpelling = true)]
    [DefaultDllImportSearchPaths(DllImportSearchPath.System32)]
    private static extern int WinVerifyTrust(IntPtr hwnd, ref Guid action, ref TrustData data);

    internal static TrustData Request(IntPtr file) => new TrustData {
        Size=(uint)Marshal.SizeOf<TrustData>(), Ui=2, // WTD_UI_NONE
        Revocation=1, SubjectType=1, Subject=file, StateAction=1,
        Flags=0x1000 | 0x80 // cached retrieval, check chain excluding root
    };
    internal static bool Check() {
        if (!OperatingSystem.IsWindows() || !Environment.Is64BitProcess ||
            string.IsNullOrWhiteSpace(Environment.ProcessPath)) return false;
        IntPtr path=IntPtr.Zero, file=IntPtr.Zero;
        try {
            string exe=Environment.ProcessPath!;
            using var hold=new FileStream(exe,FileMode.Open,FileAccess.Read,FileShare.Read);
            path=Marshal.StringToCoTaskMemUni(exe);
            var info=new FileInfo {Size=(uint)Marshal.SizeOf<FileInfo>(),FilePath=path,
                FileHandle=hold.SafeFileHandle.DangerousGetHandle()};
            file=Marshal.AllocHGlobal((int)info.Size);
            Marshal.StructureToPtr(info,file,false);
            var action=new Guid("00AAC56B-CD44-11d0-8CC2-00C04FC295EE"); // Generic Verify V2
            var data=Request(file);
            int result;
            try {
                result=WinVerifyTrust(new IntPtr(-1),ref action,ref data);
            } finally {
                data.StateAction=2; // WTD_STATEACTION_CLOSE
                WinVerifyTrust(new IntPtr(-1),ref action,ref data);
                GC.KeepAlive(hold);
            }
            if(result!=0) return false;
            // Require an embedded signature too. The host pins the exact
            // reviewed signed binary. Never infer a publisher from a task.
            using var cert=X509Certificate.CreateFromSignedFile(exe);
            return cert.Handle!=IntPtr.Zero;
        } catch(Exception) {
            return false;
        } finally {
            if(file!=IntPtr.Zero)Marshal.FreeHGlobal(file);
            if(path!=IntPtr.Zero)Marshal.FreeCoTaskMem(path);
        }
    }
}
