using System;
using System.IO;
using System.Reflection.PortableExecutable;
using System.Runtime.InteropServices;
using System.Text;
using FounderOperator;
using FileInfo = FounderOperator.NativeTrust.FileInfo;
using Data = FounderOperator.NativeTrust.TrustData;
static void Check(bool value, string expected) {
    if (!value) throw new InvalidDataException(expected);
    Console.WriteLine("PASS " + expected);
}
Check(IntPtr.Size==8 && Marshal.SizeOf<FileInfo>()==32 && Marshal.SizeOf<Data>()==88,"64-bit Windows trust layout");
Check(Marshal.OffsetOf<Data>(nameof(Data.Subject)).ToInt32()==40 &&
    Marshal.OffsetOf<Data>(nameof(Data.Flags)).ToInt32()==72 &&
    Marshal.OffsetOf<FileInfo>(nameof(FileInfo.FileHandle)).ToInt32()==16,"file pointer, flags and handle offsets");
var request=NativeTrust.Request(new IntPtr(123));
Check(request.Flags==0x1080 && request.Ui==2 && request.Revocation==1 &&
    request.Subject==new IntPtr(123) && request.SubjectType==1 && request.StateAction==1,
    "cached signature policy and no UI");
if(!OperatingSystem.IsWindows())Check(!NativeTrust.Check(),"non-Windows refusal");
if(args.Length!=1)throw new InvalidDataException("Provide the unsigned output directory.");
string dir=args[0];
var path=Path.Combine(dir,"FounderOperator.exe");
Check(Directory.GetFileSystemEntries(dir).Length==1 && File.Exists(path),"one EXE with no DLL sidecars");
byte[] payload=File.ReadAllBytes(path);
Check(payload.Length>0 && payload.Length<=300000000,"desktop runner size limit");
using var pe=new PEReader(new MemoryStream(payload));
Check(pe.PEHeaders.CoffHeader.Machine==Machine.Amd64 && pe.PEHeaders.PEHeader?.Magic==PEMagic.PE32Plus,"Windows x64 PE");
Check(pe.PEHeaders.PEHeader?.CertificateTableDirectory.Size==0,"unsigned signing input only");
foreach(var dll in new[]{"FounderOperator.dll","FlaUI.Core.dll","FlaUI.UIA3.dll","Interop.UIAutomationClient.dll","D3DCompiler_47_cor3.dll","PenImc_cor3.dll","PresentationNative_cor3.dll","vcruntime140_cor3.dll","wpfgfx_cor3.dll"})
    Check(payload.AsSpan().LastIndexOf(Encoding.UTF8.GetBytes(dll))>payload.Length-100000,"bundle index contains "+dll);
