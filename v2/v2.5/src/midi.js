(function () {
  'use strict';

  class MidiBridge {
    constructor() {
      this.access = null;
      this.connectedNames = [];
      this.onNoteOn = null;
      this.onNoteOff = null;
      this.onStatusChange = null;
    }

    init({ onNoteOn, onNoteOff, onStatusChange }) {
      this.onNoteOn = onNoteOn;
      this.onNoteOff = onNoteOff;
      this.onStatusChange = onStatusChange;

      if (!navigator.requestMIDIAccess) {
        this._emitStatus('unsupported', 'MIDI N/A');
        return;
      }

      navigator
        .requestMIDIAccess({ sysex: false })
        .then((access) => {
          this.access = access;
          this._bindInputs();
          access.onstatechange = () => this._bindInputs();
        })
        .catch(() => {
          this._emitStatus('denied', 'MIDI blocked');
        });
    }

    _bindInputs() {
      if (!this.access) return;
      const names = [];
      for (const input of this.access.inputs.values()) {
        if (input.state === 'connected') {
          names.push(input.name || 'USB MIDI');
          input.onmidimessage = (evt) => this._handleMessage(evt);
        }
      }
      this.connectedNames = names;
      if (names.length > 0) {
        this._emitStatus('connected', names[0]);
      } else {
        this._emitStatus('ready', 'MIDI ready');
      }
    }

    _handleMessage(evt) {
      const data = evt.data;
      if (!data || data.length < 3) return;
      const status = data[0] & 0xf0;
      const note = data[1];
      const velocity = data[2];

      if (status === 0x90 && velocity > 0) {
        if (this.onNoteOn) this.onNoteOn(note, velocity / 127);
      } else if (status === 0x80 || (status === 0x90 && velocity === 0)) {
        if (this.onNoteOff) this.onNoteOff(note);
      }
    }

    _emitStatus(state, label) {
      if (this.onStatusChange) {
        this.onStatusChange(state, label, this.connectedNames);
      }
    }
  }

  window.MidiBridge = new MidiBridge();
})();
