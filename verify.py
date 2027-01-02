"""Unpack the actual release into a temporary directory and compare with build inputs."""
from pathlib import Path
from tempfile import TemporaryDirectory
from hashlib import sha256
import os,struct,sys,subprocess
if not __debug__:
 raise SystemExit('Verification must run with Python assertions enabled.')
binary=Path(sys.argv[1]).absolute()
exe=Path('deb/usr/lib/7zip/7z').absolute()
def hash_file(f):
 a=sha256()
 with f.open('rb') as raw:
  for chunk in iter(lambda:raw.read(1<<20),b''):a.update(chunk)
 return a.hexdigest()
def x64(f):
 with f.open('rb') as raw:
  assert raw.read(2)==b'MZ'
  raw.seek(60);pos=struct.unpack('<I',raw.read(4))[0];raw.seek(pos)
  assert raw.read(4)==b'PE\0\0'
  assert raw.read(2)==b'\x64\x86',f
def expected():
 for root,stub in [(Path('electron/win'),''),(Path('worker'),'resources/worker')]:
  for p in root.rglob('*'):
   if not p.is_file() or p.name in ('electron.exe','default_app.asar','.package-lock.json') or '.bin' in p.parts:continue
   yield (Path(stub)/p.relative_to(root),p)
 yield Path('resources/runtime/node.exe'),Path('package/bin/node.exe')
 yield Path('resources/runtime/Node-LICENSE.txt'),Path('Node-LICENSE.txt')
with TemporaryDirectory(dir='.') as folder:
 result=subprocess.run([str(exe),'x',str(binary),'-o'+folder,'-y'],stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
 print(result.stdout.decode(errors='ignore')[-650:])
 if result.returncode:sys.exit(1)
 root=Path(folder)
 for f in [root/'Founder Hub Local.exe',root/'resources/runtime/node.exe',root/'resources/worker/node_modules/@colbymchenry/codegraph-win32-x64/lib/kernel/codegraph-kernel.node']:
  x64(f)
 failures=[]
 wanted=dict(expected())
 # Compare the NSIS plugins too. Reject additional files before invoking any extracted check.
 nsis=Path(os.environ.get('NSISDIR','deb/usr/share/nsis'))
 plugin=Path('$PLUGINSDIR')
 for name in ['System.dll','nsDialogs.dll']:
  wanted[plugin/name]=nsis/'Plugins/x86-unicode'/name
 wanted[plugin/'modern-wizard.bmp']=nsis/'Contrib/Graphics/Wizard/win.bmp'
 actual=set()
 for p in root.rglob('*'):
  if p.is_symlink():raise ValueError('Unexpected symbolic link')
  if p.is_file():actual.add(p.relative_to(root))
 # Newer 7-Zip versions also extract the generated NSIS uninstaller.
 # Verify that executable against a separate build, never against itself.
 uninstall=Path('Uninstall.exe')
 if uninstall in actual:
  reference=Path('release/reference/Uninstall.exe')
  if not reference.is_file() or reference.is_symlink():
   raise ValueError('Missing independently rebuilt NSIS uninstaller')
  wanted[uninstall]=reference
  print('Checking generated Uninstall.exe against a separate NSIS build')
 if actual!=set(wanted):
  for name,items in [('Unexpected',actual-set(wanted)),('Missing',set(wanted)-actual)]:
   for item in sorted(items)[:20]:print(name,repr(str(item)))
  raise ValueError(f'Installer has {len(actual-set(wanted))} unexpected and {len(set(wanted)-actual)} missing files')
 count=0
 for target,source in wanted.items():
  dest=root/target
  if not dest.is_file() or hash_file(dest)!=hash_file(source):failures.append(str(target))
  count+=1
 print('Expected files',count,'Number of mismatches',len(failures))
 if failures:
  print(failures[:16]);sys.exit(1)
 assert not (root/'resources/default_app.asar').exists()
 assert not (root/'electron.exe').exists()
 assert not (root/'resources/worker/worker.json').exists()
 assert (root/'resources/app.asar').is_file()
 out=subprocess.check_output(['node',str(root/'resources/worker/self-check.mjs')],text=True).strip()
 print('Extracted self-check with Linux Node',out);assert out=='PASS'
 print('Installer hash',hash_file(binary))
