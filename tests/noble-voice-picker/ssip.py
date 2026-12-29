"""Synthetic SSIP server, including a 1,000-item basic voice catalogue."""
import socket
import sys

s = socket.socket(socket.AF_UNIX)
s.bind(sys.argv[1])
s.listen(1)
c, _ = s.accept()
engine = 'espeak-ng'
mode = sys.argv[2]
modules = ['espeak-ng', 'dummy'] if mode == 'basic-only' else ['espeak-ng-mbrola', 'espeak-ng-mbrola-generic', 'espeak-ng', 'espeak-mbrola-generic', 'openjtalk', 'dummy']
with c, c.makefile('rb') as f:
    for raw in f:
        line = raw.decode().strip()
        print(line, flush=True)
        if line == 'LIST OUTPUT_MODULES':
            c.sendall((''.join(f'250-{m}\r\n' for m in modules) + '250 OK MODULE LIST SENT\r\n').encode())
        elif line == 'GET OUTPUT_MODULE':
            c.sendall(f'251-{engine}\r\n251 OK GET RETURNED\r\n'.encode())
        elif line.startswith('SET SELF OUTPUT_MODULE '):
            engine = line.split()[-1]
            c.sendall(b'200 OK\r\n' if engine in modules else b'300 INVALID\r\n')
        elif line == 'LIST SYNTHESIS_VOICES':
            if engine == 'espeak-ng':
                rows = [(f'Variant {i:03d}', 'en') for i in range(1000)]
                rows[10] = ('English London', 'en-GB')
                rows[11] = ('French York', 'fr')
                rows[12] = ('English New York City with an intentionally long descriptive voice variant', 'en-US-NYC')
                rows[13] = ('Chinese (English Latin)', 'cmn')
                rows[14] = ('Chinese (English Latin New York)', 'cmn')
                rows[15] = ('Français Montréal', 'fr-CA')
                rows[987] = ('Greek Voice 987', 'el')
            elif engine == 'espeak-ng-mbrola':
                rows = [('US1', 'en-US'), ('GR2', 'el')]
            elif engine == 'openjtalk':
                rows = [('Default', 'ja')]
            else:
                rows = []
            c.sendall((''.join(f'200-{name}\t{lang}\tnone\r\n' for name, lang in rows) + '200 OK\r\n').encode())
        else:
            c.sendall(b'200 OK\r\n')
