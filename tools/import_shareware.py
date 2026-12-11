"""Read the known 1.06 distribution without executing its DOS installer."""
import argparse
import ctypes as C
from ctypes.util import find_library
import hashlib
from pathlib import Path
import zipfile

ARCHIVE_SHA256 = "ec6c9d34b1ae0252ac0066045b6611a7919c2a0d78a3a66d9387a8f597553239"

def extract(source, output):
    if source.stat().st_size != 9094045 or hashlib.sha256(source.read_bytes()).hexdigest() != ARCHIVE_SHA256:
        raise ValueError("Expected the unmodified quake106.zip distribution")
    with zipfile.ZipFile(source) as archive:
        data = archive.read("resource.1")
    start = data.index(b"-lh5-") - 2
    lib = C.CDLL(find_library("archive"))
    pointer = C.c_void_p
    def function(name, result, *args):
        f = getattr(lib, "archive_" + name)
        f.argtypes, f.restype = args, result
        return f
    reader = function("read_new", pointer)()
    try:
        function("read_support_format_lha", C.c_int, pointer)(reader)
        buf = C.create_string_buffer(data[start:])
        if function("read_open_memory", C.c_int, pointer, pointer, C.c_size_t)(reader, buf, len(data)-start):
            raise ValueError("Invalid resource")
        entry = pointer()
        header = function("read_next_header", C.c_int, pointer, C.POINTER(pointer))
        found = False
        while True:
            status = header(reader, C.byref(entry))
            if status == 1: break
            if status: raise ValueError("Corrupt LHA header")
            name = function("entry_pathname", C.c_char_p, pointer)(entry).decode("ascii").lower().replace("\\","/")
            if name in ("id1/pak0.pak","slicnse.txt","licinfo.txt","licence.txt","license.txt"):
                size = function("entry_size", C.c_int64, pointer)(entry)
                if not 0 < size < 32_000_000: raise ValueError("Invalid member size")
                payload = C.create_string_buffer(size)
                if function("read_data", C.c_ssize_t, pointer, pointer, C.c_size_t)(reader,payload,size) != size:
                    raise ValueError("Incomplete member")
                output.mkdir(exist_ok=True,parents=True)
                (output / Path(name).name).write_bytes(payload.raw)
                found |= name.endswith(".pak")
                print(name,size,hashlib.sha256(payload.raw).hexdigest())
            else: print("Skipping", name)
        if not found: raise ValueError("Missing id1/pak0.pak")
    finally:
        function("read_free", C.c_int, pointer)(reader)
if __name__ == "__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("archive",type=Path)
    p.add_argument("private_directory",type=Path)
    args=p.parse_args()
    extract(args.archive,args.private_directory)
