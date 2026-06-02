class SynthPlayer {
    constructor() {
        this.ctx = null;
        this.isPlaying = false;
        this.interval = null;
        this.isMuted = false;
        
        // Tetris Theme A (Korobeiniki)
        this.notes = {
            'E5': 659.25, 'D5': 587.33, 'C5': 523.25, 'B4': 493.88,
            'A4': 440.00, 'G#4': 415.30, 'G4': 392.00, 'F4': 349.23, 'E4': 329.63
        };

        this.melody = [
            { note: 'E5', duration: 1 }, { note: 'B4', duration: 0.5 }, { note: 'C5', duration: 0.5 }, { note: 'D5', duration: 1 },
            { note: 'C5', duration: 0.5 }, { note: 'B4', duration: 0.5 }, { note: 'A4', duration: 1 }, { note: 'A4', duration: 0.5 },
            { note: 'C5', duration: 0.5 }, { note: 'E5', duration: 1 }, { note: 'D5', duration: 0.5 }, { note: 'C5', duration: 0.5 },
            { note: 'B4', duration: 1.5 }, { note: 'C5', duration: 0.5 }, { note: 'D5', duration: 1 }, { note: 'E5', duration: 1 },
            { note: 'C5', duration: 1 }, { note: 'A4', duration: 1 }, { note: 'A4', duration: 2 },
            
            { note: 'D5', duration: 1.5 }, { note: 'F4', duration: 0.5 }, { note: 'A4', duration: 1 }, { note: 'G4', duration: 0.5 }, { note: 'F4', duration: 0.5 },
            { note: 'E5', duration: 1.5 }, { note: 'C5', duration: 0.5 }, { note: 'E5', duration: 1 }, { note: 'D5', duration: 0.5 }, { note: 'C5', duration: 0.5 },
            { note: 'B4', duration: 1 }, { note: 'B4', duration: 0.5 }, { note: 'C5', duration: 0.5 }, { note: 'D5', duration: 1 }, { note: 'E5', duration: 1 },
            { note: 'C5', duration: 1 }, { note: 'A4', duration: 1 }, { note: 'A4', duration: 2 }
        ];
    }

    init() {
        if (!this.ctx) {
            this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        }
    }

    playNote(frequency, startTime, duration) {
        if (!this.ctx || this.isMuted) return;
        
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        
        osc.type = 'square';
        osc.frequency.value = frequency;
        
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        
        // Envelope to make it sound like 8-bit staccato
        gain.gain.setValueAtTime(0, startTime);
        gain.gain.linearRampToValueAtTime(0.1, startTime + 0.05); // attack
        gain.gain.setValueAtTime(0.1, startTime + duration - 0.05); // sustain
        gain.gain.linearRampToValueAtTime(0, startTime + duration); // release
        
        osc.start(startTime);
        osc.stop(startTime + duration);
    }

    play() {
        this.init();
        if (this.isPlaying) return;
        
        this.ctx.resume();
        this.isPlaying = true;
        
        const bpm = 140;
        const beatDuration = 60 / bpm; // duration of 1 beat (a quarter note)
        
        let noteIndex = 0;
        let nextNoteTime = this.ctx.currentTime + 0.1;

        const scheduleNotes = () => {
            if (!this.isPlaying) return;
            
            // Schedule ahead
            while (nextNoteTime < this.ctx.currentTime + 0.5) {
                const step = this.melody[noteIndex];
                const noteDur = step.duration * beatDuration;
                
                this.playNote(this.notes[step.note], nextNoteTime, noteDur * 0.8); // 0.8 to leave a gap between notes
                
                nextNoteTime += noteDur;
                noteIndex = (noteIndex + 1) % this.melody.length;
            }
            
            this.interval = setTimeout(scheduleNotes, 100);
        };
        
        scheduleNotes();
    }

    stop() {
        this.isPlaying = false;
        if (this.interval) clearTimeout(this.interval);
        if (this.ctx) {
            this.ctx.suspend();
        }
    }

    playEffect(freq, type, duration, vol = 0.1, sweep = null) {
        if (this.isMuted) return;
        this.init();
        if (this.ctx.state === 'suspended') this.ctx.resume();
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        
        osc.type = type;
        osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
        if (sweep) {
            osc.frequency.exponentialRampToValueAtTime(sweep, this.ctx.currentTime + duration);
        }
        
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        
        gain.gain.setValueAtTime(vol, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + duration);
        
        osc.start(this.ctx.currentTime);
        osc.stop(this.ctx.currentTime + duration);
    }

    playCountdownBeep(isGo) {
        if (isGo) {
            this.playEffect(880, 'square', 0.5, 0.15); // High beep for GO
        } else {
            this.playEffect(440, 'square', 0.2, 0.1); // Lower beep for 3, 2, 1
        }
    }

    playDropSound() {
        this.playEffect(150, 'square', 0.1, 0.1, 50); // Low thump with pitch sweep down
    }

    playLineClearSound(lines) {
        this.init();
        if (this.ctx.state === 'suspended') this.ctx.resume();
        
        const now = this.ctx.currentTime;
        // Rising arpeggio based on lines cleared
        const freqs = [440, 554, 659, 880]; // A4, C#5, E5, A5
        for (let i = 0; i < lines && i < freqs.length; i++) {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'square';
            osc.frequency.value = freqs[i];
            
            osc.connect(gain);
            gain.connect(this.ctx.destination);
            
            gain.gain.setValueAtTime(0, now + i * 0.15);
            gain.gain.linearRampToValueAtTime(0.1, now + i * 0.15 + 0.05);
            gain.gain.exponentialRampToValueAtTime(0.01, now + i * 0.15 + 0.3);
            
            osc.start(now + i * 0.15);
            osc.stop(now + i * 0.15 + 0.3);
        }
    }

    playGameOverSound() {
        this.init();
        if (this.ctx.state === 'suspended') this.ctx.resume();
        const now = this.ctx.currentTime;
        const freqs = [300, 280, 260, 200];
        
        for (let i = 0; i < freqs.length; i++) {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'sawtooth';
            osc.frequency.value = freqs[i];
            
            osc.connect(gain);
            gain.connect(this.ctx.destination);
            
            gain.gain.setValueAtTime(0, now + i * 0.3);
            gain.gain.linearRampToValueAtTime(0.15, now + i * 0.3 + 0.05);
            gain.gain.exponentialRampToValueAtTime(0.01, now + i * 0.3 + 0.4);
            
            osc.start(now + i * 0.3);
            osc.stop(now + i * 0.3 + 0.4);
        }
    }

    setMuted(muted) {
        this.isMuted = muted;
    }
}

export const musicPlayer = new SynthPlayer();
