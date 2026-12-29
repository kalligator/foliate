#!/usr/bin/env python3
"""Private PCM stream with real pause/resume on its own PulseAudio sink input.

Runs under system Python (GStreamer bindings), independently of the model venv.
PCM arrives via stdin; a private socket carries only control/acknowledgements.
Closing the socket or killing the process releases the stream even when paused.
"""
import argparse
import os
import socket
import sys
import gi

gi.require_version('Gst', '1.0')
from gi.repository import Gst, GLib

Gst.init(None)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--check', action='store_true')
    parser.add_argument('--control-fd', type=int)
    parser.add_argument('--server')
    parser.add_argument('--sink')
    parser.add_argument('--rate', type=int)
    parser.add_argument('--volume', type=int)
    args = parser.parse_args()
    if args.check:
        return 0 if all(Gst.ElementFactory.find(name) for name in
                        ('fdsrc', 'rawaudioparse', 'pulsesink')) else 1
    if not args.server or not args.sink or not args.rate or args.control_fd is None:
        return 2
    private = args.server.startswith('unix:/tmp/foliate-neural-audio.') and args.sink == 'foliate_test'
    local = args.server == f'unix:/run/user/{os.getuid()}/pulse/native' and args.sink == '@DEFAULT_SINK@'
    if not (private or local):
        return 2
    control = socket.socket(fileno=args.control_fd)
    pipe = Gst.Pipeline.new('foliate-narration')
    source = Gst.ElementFactory.make('fdsrc')
    raw = Gst.ElementFactory.make('rawaudioparse')
    sink = Gst.ElementFactory.make('pulsesink')
    if not all((pipe, source, raw, sink)):
        return 2
    source.set_property('fd', 0)
    source.set_property('blocksize', 960)
    raw.set_property('sample-rate', args.rate)
    raw.set_property('num-channels', 1)
    raw.set_property('pcm-format', 's16le')
    sink.set_property('server', args.server)
    if args.sink != '@DEFAULT_SINK@':
        sink.set_property('device', args.sink)
    sink.set_property('client-name', 'FoliateNeuralTrial')
    sink.set_property('buffer-time', 40000)
    sink.set_property('latency-time', 10000)
    if args.volume is not None:
        # GStreamer volume is linear amplitude; Pulse's UI scale is cubic.
        sink.set_property('volume', (args.volume / 65536) ** 3)
    for element in (source, raw, sink):
        pipe.add(element)
    if not source.link(raw) or not raw.link(sink):
        return 2
    loop = GLib.MainLoop()
    failed = False
    data = b''

    def on_message(_bus, message):
        nonlocal failed
        if message.type == Gst.MessageType.ERROR:
            failed = True
            loop.quit()
        elif message.type == Gst.MessageType.EOS:
            loop.quit()

    def on_control(_fd, condition):
        nonlocal data, failed
        if condition & (GLib.IO_HUP | GLib.IO_ERR | GLib.IO_NVAL):
            failed = True
            loop.quit()
            return False
        received = control.recv(128)
        if not received:
            failed = True
            loop.quit()
            return False
        data += received
        while b'\n' in data:
            command, data = data.split(b'\n', 1)
            if command not in (b'pause', b'resume'):
                failed = True
                loop.quit()
                return False
            target = Gst.State.PAUSED if command == b'pause' else Gst.State.PLAYING
            ok = pipe.set_state(target) != Gst.StateChangeReturn.FAILURE
            try:
                control.sendall(b'OK\n' if ok else b'ERROR\n')
            except OSError:
                failed = True
                loop.quit()
                return False
        return True

    bus = pipe.get_bus()
    bus.add_signal_watch()
    bus.connect('message', on_message)
    GLib.io_add_watch(control.fileno(), GLib.IO_IN | GLib.IO_HUP | GLib.IO_ERR | GLib.IO_NVAL, on_control)
    try:
        if pipe.set_state(Gst.State.PLAYING) == Gst.StateChangeReturn.FAILURE:
            return 2
        loop.run()
        return int(failed)
    finally:
        pipe.set_state(Gst.State.NULL)
        control.close()


if __name__ == '__main__':
    sys.exit(main())
