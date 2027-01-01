"""Trusted WSL 2 launcher for the pinned, separately obtained Linux x64 Core.
No shell, PATH lookup at dispatch, network download, privilege change or package manager.
"""
from pathlib import Path
import base64, hashlib, json, os, platform, pwd, re, shutil, sys, tarfile, tempfile

ARCHIVE = 'f86ae0157b4ed28767c580c443e04027b62fe14e6f3260786f44cd265a242587'
TREE = '284c1de8d69aa7aefe654223158b15b67e24d5259ed6debdec2eaaa2ad0ae44d'
SIZE = 156391904

def check(value):
    if not value:
        raise ValueError('OpenHuman verification failed')

def folder(d):
    d.mkdir(mode=0o700, exist_ok=True)
    check(d.resolve() == d and d.is_dir() and d.stat().st_uid == os.getuid())
    return d

def verify(d):
    hashes = {}
    for file in d.rglob('*'):
        check(not file.is_symlink() and file.stat().st_uid == os.getuid())
        if file.is_dir():
            continue
        check(file.is_file() and file.stat().st_nlink == 1)
        sha = hashlib.sha256()
        with file.open('rb') as f:
            for b in iter(lambda: f.read(1024*1024), b''):
                sha.update(b)
        hashes[file.relative_to(d).as_posix()] = sha.hexdigest()
    check(hashlib.sha256(json.dumps(hashes, separators=(',', ':'), sort_keys=True).encode()).hexdigest() == TREE)
    check(os.access(d/'openhuman-core', os.X_OK))

def install(root, dest, stream):
    with tempfile.TemporaryFile(dir=root) as raw:
        sha = hashlib.sha256()
        while True:
            part = stream.read(1024*1024)
            if not part:
                break
            check(raw.tell()+len(part) <= SIZE)
            sha.update(part)
            raw.write(part)
        check(raw.tell() == SIZE and sha.hexdigest() == ARCHIVE)
        if dest.exists():
            verify(folder(dest))
            return
        raw.seek(0)
        stage = Path(tempfile.mkdtemp(dir=root))
        try:
            with tarfile.open(fileobj=raw, mode='r:gz') as tar:
                for f in tar:
                    if f.name == 'openhuman-tui':
                        continue
                    file = stage/f.name
                    check((f.name.startswith('bundled-modules/') or f.name in ['openhuman-core','bundled-modules']) and stage in file.resolve().parents)
                    if f.isdir():
                        file.mkdir(mode=0o700, parents=True, exist_ok=True)
                        continue
                    check(f.isfile() and not f.issym() and not f.islnk())
                    file.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
                    with tar.extractfile(f) as src, file.open('xb') as dst:
                        shutil.copyfileobj(src, dst)
                    file.chmod(0o700 if f.mode & 0o111 else 0o600)
            verify(stage)
            stage.rename(dest)
        finally:
            if stage.exists():
                shutil.rmtree(stage)

def main(home, argv):
    os.umask(0o077)
    check(os.getuid()!=0 and platform.machine()=='x86_64' and home.is_absolute() and home.is_dir() and home.resolve()==home)
    root = folder(home/'.founder-hub-core')
    dest = root/'0.64.15'
    if argv == ['install']:
        install(root, dest, sys.stdin.buffer)
        print('FH-CORE-READY', flush=True)
        return
    check(len(argv)==3 and argv[0] in ['search','specialist'] and re.fullmatch('[a-f0-9]{32}',argv[1]))
    check(dest.exists())
    verify(folder(dest))
    role = folder(folder(root/'profiles')/argv[1])
    base = folder(role/'.openhuman')
    wd = folder(base/'workspace')
    config = base/'config.toml'
    if not config.exists():
        defaults = base64.b64decode(argv[2], validate=True)
        check(0 < len(defaults) < 4096)
        with config.open('xb') as f:
            f.write(defaults)
    check(config.is_file() and config.resolve()==config and config.stat().st_nlink==1)
    env = dict(HOME=str(role), TMPDIR=str(folder(role/'tmp')), LANG='C.UTF-8',
               OPENHUMAN_WORKSPACE=str(wd), OPENHUMAN_PROJECTS_DIR=str(folder(role/'projects')),
               OPENHUMAN_ACTION_DIR=str(wd))
    if argv[0]=='search':
        env.update(OPENHUMAN_SEARXNG_ENABLED='true',OPENHUMAN_SEARXNG_BASE_URL='http://127.0.0.1:8080',
                   OPENHUMAN_SEARXNG_MAX_RESULTS='5',OPENHUMAN_SEARXNG_TIMEOUT_SECONDS='10')
    os.chdir(wd)
    exe=str(dest/'openhuman-core')
    os.execve(exe,[exe,'mcp'],env)

if __name__=='__main__':
    try:
        main(Path(pwd.getpwuid(os.getuid()).pw_dir),sys.argv[1:])
    except Exception:
        print('OpenHuman needs a verified Core install under a standard WSL user.', file=sys.stderr)
        sys.exit(1)
