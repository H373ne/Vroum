/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import p5 from 'p5';
import { 
  Play, Square, Trash2, Zap, Music, Drum, Guitar, Disc, Settings2, Info, Waves, Sliders, Activity, Volume2,
  Mic2, Speaker, Radio, Piano, Music2, Music3, Music4, Headphones
} from 'lucide-react';

// --- Audio Engine Constants ---
const LOOKAHEAD = 25.0; // How often to call scheduler (ms)
const SCHEDULE_AHEAD_TIME = 0.1; // How far ahead to schedule audio (s)

export default function App() {
  const [isPlaying, setIsPlaying] = useState(false);
  const [bpm, setBpm] = useState(120);
  const [trackDivisions, setTrackDivisions] = useState<number[]>(new Array(8).fill(16));
  const [trackInstruments, setTrackInstruments] = useState<string[]>([
    'kick', 'snare', 'hat', 'bass_a', 'guit_e', 'techno_acid', 'reggae_bubble', 'techno_stab'
  ]);
  const [distortionLevel, setDistortionLevel] = useState(0);
  const [reverbLevel, setReverbLevel] = useState(0);
  const [isLooperRecording, setIsLooperRecording] = useState(false);
  const [isLooping, setIsLooping] = useState(true);
  const [genre, setGenre] = useState<'techno' | 'reggae' | 'custom'>('custom');
  
  const canvasRef = useRef<HTMLDivElement>(null);
  const p5Instance = useRef<p5 | null>(null);
  
  // Audio State Refs
  const audioCtx = useRef<AudioContext | null>(null);
  const distortionNode = useRef<WaveShaperNode | null>(null);
  const reverbNode = useRef<ConvolverNode | null>(null);
  const reverbGain = useRef<GainNode | null>(null);
  const mainGain = useRef<GainNode | null>(null);
  const trackNextNoteTimes = useRef<number[]>(new Array(8).fill(0));
  const trackSteps = useRef<number[]>(new Array(8).fill(0));
  const timerID = useRef<number | null>(null);
  const sequence = useRef<boolean[][]>(
    new Array(8).fill(null).map(() => new Array(16).fill(false))
  );

  const INSTRUMENTS = [
    // Batterie
    { id: 'kick', name: 'G. Caisse', icon: <Drum className="w-3 h-3" />, category: 'Batterie', freq: 0 },
    { id: 'snare', name: 'C. Claire', icon: <Music2 className="w-3 h-3" />, category: 'Batterie', freq: 0 },
    { id: 'hat', name: 'Charley', icon: <Disc className="w-3 h-3" />, category: 'Batterie', freq: 0 },
    { id: 'tom', name: 'Tom', icon: <Music3 className="w-3 h-3" />, category: 'Batterie', freq: 0 },
    { id: 'clap', name: 'Clap', icon: <Music4 className="w-3 h-3" />, category: 'Batterie', freq: 0 },
    // Basse (4 notes)
    { id: 'bass_e', name: 'Basse Mi', icon: <Music className="w-3 h-3" />, category: 'Basse', freq: 41.20 },
    { id: 'bass_a', name: 'Basse La', icon: <Headphones className="w-3 h-3" />, category: 'Basse', freq: 55.00 },
    { id: 'bass_d', name: 'Basse Ré', icon: <Speaker className="w-3 h-3" />, category: 'Basse', freq: 73.42 },
    { id: 'bass_g', name: 'Basse Sol', icon: <Mic2 className="w-3 h-3" />, category: 'Basse', freq: 98.00 },
    // Guitare (7 notes)
    { id: 'guit_c', name: 'Guit Do', icon: <Guitar className="w-3 h-3" />, category: 'Guitare', freq: 130.81 },
    { id: 'guit_d', name: 'Guit Ré', icon: <Guitar className="w-3 h-3" />, category: 'Guitare', freq: 146.83 },
    { id: 'guit_e', name: 'Guit Mi', icon: <Guitar className="w-3 h-3" />, category: 'Guitare', freq: 164.81 },
    { id: 'guit_f', name: 'Guit Fa', icon: <Guitar className="w-3 h-3" />, category: 'Guitare', freq: 174.61 },
    { id: 'guit_g', name: 'Guit Sol', icon: <Guitar className="w-3 h-3" />, category: 'Guitare', freq: 196.00 },
    { id: 'guit_a', name: 'Guit La', icon: <Guitar className="w-3 h-3" />, category: 'Guitare', freq: 220.00 },
    { id: 'guit_b', name: 'Guit Si', icon: <Guitar className="w-3 h-3" />, category: 'Guitare', freq: 246.94 },
    // Techno
    { id: 'techno_acid', name: 'Acid 303', icon: <Zap className="w-3 h-3" />, category: 'Techno' },
    { id: 'techno_stab', name: 'Rave Stab', icon: <Piano className="w-3 h-3" />, category: 'Techno' },
    { id: 'techno_noise', name: 'Bruit Blanc', icon: <Waves className="w-3 h-3" />, category: 'Techno' },
    { id: 'techno_fm', name: 'Perc FM', icon: <Activity className="w-3 h-3" />, category: 'Techno' },
    { id: 'techno_lead', name: 'Lead Hard', icon: <Sliders className="w-3 h-3" />, category: 'Techno' },
    // Reggae
    { id: 'reggae_bubble', name: 'Orgue Bubble', icon: <Piano className="w-3 h-3" />, category: 'Reggae' },
    { id: 'reggae_skank', name: 'Skank', icon: <Guitar className="w-3 h-3" />, category: 'Reggae' },
    { id: 'reggae_siren', name: 'Sirène Dub', icon: <Radio className="w-3 h-3" />, category: 'Reggae' },
    { id: 'reggae_rim', name: 'Rimshot', icon: <Drum className="w-3 h-3" />, category: 'Reggae' },
    { id: 'reggae_splash', name: 'Echo Splash', icon: <Waves className="w-3 h-3" />, category: 'Reggae' },
  ];

  // --- Distortion Curve ---
  const makeDistortionCurve = (amount: number) => {
    const k = amount;
    const n_samples = 44100;
    const curve = new Float32Array(n_samples);
    const deg = Math.PI / 180;
    for (let i = 0; i < n_samples; ++i) {
      const x = (i * 2) / n_samples - 1;
      curve[i] = ((3 + k) * x * 20 * deg) / (Math.PI + k * Math.abs(x));
    }
    return curve;
  };

  const createImpulseResponse = () => {
    if (!audioCtx.current) return null;
    const sampleRate = audioCtx.current.sampleRate;
    const length = sampleRate * 2; // 2 seconds
    const impulse = audioCtx.current.createBuffer(2, length, sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const data = impulse.getChannelData(channel);
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 2);
      }
    }
    return impulse;
  };

  const initAudio = () => {
    if (!audioCtx.current) {
      audioCtx.current = new (window.AudioContext || (window as any).webkitAudioContext)();
      
      mainGain.current = audioCtx.current.createGain();
      distortionNode.current = audioCtx.current.createWaveShaper();
      distortionNode.current.curve = makeDistortionCurve(distortionLevel * 400);
      distortionNode.current.oversample = '4x';

      reverbNode.current = audioCtx.current.createConvolver();
      reverbNode.current.buffer = createImpulseResponse();
      reverbGain.current = audioCtx.current.createGain();
      reverbGain.current.gain.value = reverbLevel * 0.4;

      // Signal chain
      distortionNode.current.connect(mainGain.current); // Dry
      distortionNode.current.connect(reverbNode.current);
      reverbNode.current.connect(reverbGain.current);
      reverbGain.current.connect(mainGain.current); // Wet
      
      mainGain.current.connect(audioCtx.current.destination);
    }
  };

  useEffect(() => {
    if (distortionNode.current) {
      distortionNode.current.curve = makeDistortionCurve(distortionLevel * 400);
    }
  }, [distortionLevel]);

  useEffect(() => {
    if (reverbGain.current && audioCtx.current) {
      reverbGain.current.gain.setTargetAtTime(reverbLevel * 0.4, audioCtx.current.currentTime, 0.1);
    }
  }, [reverbLevel]);

  // --- Audio Synthesis Functions ---

  const playKick = (time: number, isTom = false) => {
    if (!audioCtx.current || !distortionNode.current) return;
    const osc = audioCtx.current.createOscillator();
    const gain = audioCtx.current.createGain();

    const startFreq = isTom ? 250 : (genre === 'techno' ? 180 : 120);
    const endFreq = 0.01;
    const decay = isTom ? 0.3 : (genre === 'techno' ? 0.4 : 0.6);

    osc.frequency.setValueAtTime(startFreq, time);
    osc.frequency.exponentialRampToValueAtTime(endFreq, time + decay);

    gain.gain.setValueAtTime(isTom ? 0.6 : 1, time);
    gain.gain.exponentialRampToValueAtTime(0.01, time + decay);

    osc.connect(gain);
    gain.connect(distortionNode.current);

    osc.start(time);
    osc.stop(time + decay);
  };

  const playClap = (time: number) => {
    if (!audioCtx.current || !distortionNode.current) return;
    const noise = audioCtx.current.createBufferSource();
    const bufferSize = audioCtx.current.sampleRate * 0.1;
    const buffer = audioCtx.current.createBuffer(1, bufferSize, audioCtx.current.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
    noise.buffer = buffer;

    const filter = audioCtx.current.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1200;
    
    const gain = audioCtx.current.createGain();
    gain.gain.setValueAtTime(0.5, time);
    gain.gain.exponentialRampToValueAtTime(0.01, time + 0.1);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(distortionNode.current);
    noise.start(time);
    noise.stop(time + 0.1);
  };

  const playSnare = (time: number) => {
    if (!audioCtx.current || !distortionNode.current) return;
    
    // Reggae Snare: "Rimshot" style, higher pitch
    const isReggae = genre === 'reggae';
    
    const bufferSize = audioCtx.current.sampleRate * 0.1;
    const buffer = audioCtx.current.createBuffer(1, bufferSize, audioCtx.current.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = audioCtx.current.createBufferSource();
    noise.buffer = buffer;

    const noiseFilter = audioCtx.current.createBiquadFilter();
    noiseFilter.type = 'highpass';
    noiseFilter.frequency.value = isReggae ? 2000 : 1000;
    noise.connect(noiseFilter);

    const noiseEnvelope = audioCtx.current.createGain();
    noiseFilter.connect(noiseEnvelope);
    noiseEnvelope.connect(distortionNode.current);

    const osc = audioCtx.current.createOscillator();
    osc.type = isReggae ? 'sine' : 'triangle';
    const oscEnvelope = audioCtx.current.createGain();

    osc.connect(oscEnvelope);
    oscEnvelope.connect(distortionNode.current);

    noiseEnvelope.gain.setValueAtTime(isReggae ? 0.4 : 1, time);
    noiseEnvelope.gain.exponentialRampToValueAtTime(0.01, time + 0.1);
    noise.start(time);
    noise.stop(time + 0.1);

    osc.frequency.setValueAtTime(isReggae ? 250 : 100, time);
    oscEnvelope.gain.setValueAtTime(0.7, time);
    oscEnvelope.gain.exponentialRampToValueAtTime(0.01, time + 0.1);
    osc.start(time);
    osc.stop(time + 0.1);
  };

  const playHiHat = (time: number) => {
    if (!audioCtx.current || !distortionNode.current) return;
    const bufferSize = audioCtx.current.sampleRate * 0.05;
    const buffer = audioCtx.current.createBuffer(1, bufferSize, audioCtx.current.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = audioCtx.current.createBufferSource();
    noise.buffer = buffer;

    const filter = audioCtx.current.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = genre === 'reggae' ? 8000 : 7000;

    const envelope = audioCtx.current.createGain();
    
    noise.connect(filter);
    filter.connect(envelope);
    envelope.connect(distortionNode.current);

    envelope.gain.setValueAtTime(0.3, time);
    envelope.gain.exponentialRampToValueAtTime(0.01, time + 0.05);

    noise.start(time);
    noise.stop(time + 0.05);
  };

  const playGuitar = (time: number, freq = 146.83) => {
    if (!audioCtx.current || !distortionNode.current) return;
    const osc = audioCtx.current.createOscillator();
    const gain = audioCtx.current.createGain();
    const filter = audioCtx.current.createBiquadFilter();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, time);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.99, time + 0.5);
    
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(3000, time);
    filter.frequency.exponentialRampToValueAtTime(500, time + 0.5);

    gain.gain.setValueAtTime(0.5, time);
    gain.gain.exponentialRampToValueAtTime(0.01, time + 0.5);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(distortionNode.current);

    osc.start(time);
    osc.stop(time + 0.5);
  };

  const playSynth = (time: number) => {
    if (!audioCtx.current || !distortionNode.current) return;
    
    if (genre === 'custom') {
      playGuitar(time);
      return;
    }

    const osc = audioCtx.current.createOscillator();
    const gain = audioCtx.current.createGain();
    const filter = audioCtx.current.createBiquadFilter();

    osc.type = genre === 'reggae' ? 'square' : 'sawtooth';
    osc.frequency.setValueAtTime(genre === 'reggae' ? 440 : 220, time);
    
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(genre === 'techno' ? 4000 : 2000, time);
    filter.frequency.exponentialRampToValueAtTime(genre === 'reggae' ? 1000 : 200, time + 0.2);

    gain.gain.setValueAtTime(0.2, time);
    gain.gain.exponentialRampToValueAtTime(0.01, time + 0.3);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(distortionNode.current);

    osc.start(time);
    osc.stop(time + 0.3);
  };

  const playBass = (time: number, freq = 55.00) => {
    if (!audioCtx.current || !distortionNode.current) return;
    const osc = audioCtx.current.createOscillator();
    const gain = audioCtx.current.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, time);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.95, time + 0.4);
    gain.gain.setValueAtTime(0.6, time);
    gain.gain.exponentialRampToValueAtTime(0.01, time + 0.4);
    osc.connect(gain);
    gain.connect(distortionNode.current);
    osc.start(time);
    osc.stop(time + 0.4);
  };

  const playTechnoAcid = (time: number) => {
    if (!audioCtx.current || !distortionNode.current) return;
    const osc = audioCtx.current.createOscillator();
    const gain = audioCtx.current.createGain();
    const filter = audioCtx.current.createBiquadFilter();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(110, time);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(3000, time);
    filter.frequency.exponentialRampToValueAtTime(300, time + 0.15);
    filter.Q.value = 15;
    gain.gain.setValueAtTime(0.3, time);
    gain.gain.exponentialRampToValueAtTime(0.01, time + 0.2);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(distortionNode.current);
    osc.start(time);
    osc.stop(time + 0.2);
  };

  const playReggaeBubble = (time: number) => {
    if (!audioCtx.current || !distortionNode.current) return;
    const osc = audioCtx.current.createOscillator();
    const gain = audioCtx.current.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(440, time);
    gain.gain.setValueAtTime(0.4, time);
    gain.gain.exponentialRampToValueAtTime(0.01, time + 0.1);
    osc.connect(gain);
    gain.connect(distortionNode.current);
    osc.start(time);
    osc.stop(time + 0.1);
  };

  const playDubSiren = (time: number) => {
    if (!audioCtx.current || !distortionNode.current) return;
    const osc = audioCtx.current.createOscillator();
    const lfo = audioCtx.current.createOscillator();
    const lfoGain = audioCtx.current.createGain();
    const gain = audioCtx.current.createGain();
    osc.type = 'square';
    lfo.type = 'sine';
    lfo.frequency.value = 5;
    lfoGain.gain.value = 100;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    osc.frequency.setValueAtTime(800, time);
    osc.frequency.exponentialRampToValueAtTime(400, time + 0.5);
    gain.gain.setValueAtTime(0.2, time);
    gain.gain.exponentialRampToValueAtTime(0.01, time + 0.5);
    osc.connect(gain);
    gain.connect(distortionNode.current);
    lfo.start(time);
    osc.start(time);
    lfo.stop(time + 0.5);
    osc.stop(time + 0.5);
  };

  const playScratch = (time: number, speed: number = 1) => {
    if (!audioCtx.current || !distortionNode.current) return;
    
    const osc = audioCtx.current.createOscillator();
    const gain = audioCtx.current.createGain();
    const filter = audioCtx.current.createBiquadFilter();
    
    // Friction noise for realism
    const noise = audioCtx.current.createBufferSource();
    const bufferSize = audioCtx.current.sampleRate * 0.2;
    const noiseBuffer = audioCtx.current.createBuffer(1, bufferSize, audioCtx.current.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      output[i] = Math.random() * 2 - 1;
    }
    noise.buffer = noiseBuffer;
    const noiseGain = audioCtx.current.createGain();
    
    osc.type = 'sawtooth';
    const baseFreq = 60 * speed;
    osc.frequency.setValueAtTime(baseFreq, time);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 5, time + 0.04);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.2, time + 0.15);
    
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(600 * speed, time);
    filter.frequency.exponentialRampToValueAtTime(2500 * speed, time + 0.06);
    filter.frequency.exponentialRampToValueAtTime(300 * speed, time + 0.18);
    filter.Q.value = 8;
    
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(0.6, time + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.2);
    
    noiseGain.gain.setValueAtTime(0.15, time);
    noiseGain.gain.exponentialRampToValueAtTime(0.01, time + 0.15);
    
    osc.connect(filter);
    noise.connect(noiseGain);
    noiseGain.connect(filter);
    filter.connect(gain);
    gain.connect(distortionNode.current);
    
    osc.start(time);
    noise.start(time);
    osc.stop(time + 0.2);
    noise.stop(time + 0.2);
  };

  const handleScratch = () => {
    initAudio();
    const now = audioCtx.current?.currentTime || 0;
    playScratch(now, 1 + Math.random() * 2);
  };

  const playInstrument = (instId: string, time: number) => {
    const inst = INSTRUMENTS.find(i => i.id === instId);
    const freq = inst?.freq || 0;

    if (instId.startsWith('guit_')) {
      playGuitar(time, freq);
      return;
    }
    if (instId.startsWith('bass_')) {
      playBass(time, freq);
      return;
    }

    switch (instId) {
      case 'kick': playKick(time); break;
      case 'snare': playSnare(time); break;
      case 'hat': playHiHat(time); break;
      case 'tom': playKick(time, true); break;
      case 'clap': playClap(time); break;
      case 'techno_acid': playTechnoAcid(time); break;
      case 'techno_stab': playSynth(time); break;
      case 'techno_noise': 
        if (!audioCtx.current || !distortionNode.current) return;
        const oscNoise = audioCtx.current.createOscillator();
        const gainNoise = audioCtx.current.createGain();
        oscNoise.type = 'sawtooth';
        oscNoise.frequency.value = 10000;
        gainNoise.gain.setValueAtTime(0.1, time);
        gainNoise.gain.linearRampToValueAtTime(0, time + 0.1);
        oscNoise.connect(gainNoise); 
        gainNoise.connect(distortionNode.current);
        oscNoise.start(time); 
        oscNoise.stop(time + 0.1);
        break;
      case 'techno_fm': playKick(time); break;
      case 'techno_lead': playSynth(time); break;
      case 'reggae_bubble': playReggaeBubble(time); break;
      case 'reggae_skank': playGuitar(time, 440); break;
      case 'reggae_siren': playDubSiren(time); break;
      case 'reggae_rim': playSnare(time); break;
      case 'reggae_splash': playHiHat(time); break;
      default: playKick(time);
    }
  };

  const triggerLive = (trackIndex: number) => {
    initAudio();
    const now = audioCtx.current?.currentTime || 0;
    playInstrument(trackInstruments[trackIndex], now);

    if (isLooperRecording && isPlaying) {
      const step = trackSteps.current[trackIndex];
      sequence.current[trackIndex][step] = true;
    }
  };

  // --- Scheduler Logic ---

  const scheduleNote = (trackIndex: number, time: number) => {
    const step = trackSteps.current[trackIndex];
    if (isLooping && sequence.current[trackIndex][step]) {
      playInstrument(trackInstruments[trackIndex], time);
    }
  };

  const scheduler = () => {
    if (!audioCtx.current) return;
    const secondsPerBeat = 60.0 / bpm;

    for (let i = 0; i < 8; i++) {
      const notesPerBeat = trackDivisions[i] / 4;
      const noteDuration = secondsPerBeat / notesPerBeat;

      while (trackNextNoteTimes.current[i] < audioCtx.current.currentTime + SCHEDULE_AHEAD_TIME) {
        scheduleNote(i, trackNextNoteTimes.current[i]);
        trackNextNoteTimes.current[i] += noteDuration;
        trackSteps.current[i] = (trackSteps.current[i] + 1) % trackDivisions[i];
      }
    }
    timerID.current = window.setTimeout(scheduler, LOOKAHEAD);
  };

  // --- Interaction Handlers ---

  const togglePlay = () => {
    initAudio();

    if (audioCtx.current?.state === 'suspended') {
      audioCtx.current.resume();
    }

    if (!isPlaying) {
      const now = audioCtx.current?.currentTime || 0;
      trackSteps.current = new Array(8).fill(0);
      trackNextNoteTimes.current = new Array(8).fill(now);
      scheduler();
      setIsPlaying(true);
    } else {
      if (timerID.current) clearTimeout(timerID.current);
      setIsPlaying(false);
    }
  };

  const applyPreset = (type: 'techno' | 'reggae') => {
    setGenre(type);
    clearSequence();
    if (type === 'techno') {
      setBpm(130);
      setTrackDivisions(new Array(8).fill(16));
      setTrackInstruments(['kick', 'snare', 'hat', 'bass_a', 'techno_acid', 'techno_stab', 'techno_noise', 'techno_lead']);
      for (let i = 0; i < 16; i += 4) sequence.current[0][i] = true;
      sequence.current[1][4] = true;
      sequence.current[1][12] = true;
      for (let i = 2; i < 16; i += 4) sequence.current[2][i] = true;
    } else if (type === 'reggae') {
      setBpm(75);
      setTrackDivisions(new Array(8).fill(8));
      setTrackInstruments(['kick', 'reggae_rim', 'hat', 'bass_e', 'reggae_skank', 'reggae_bubble', 'reggae_siren', 'reggae_splash']);
      sequence.current[0][0] = true;
      sequence.current[1][2] = true;
      sequence.current[1][6] = true;
      for (let i = 1; i < 8; i += 2) sequence.current[5][i] = true;
    }
  };

  const handleDivisionChange = (trackIndex: number, newDivision: number) => {
    const newDivs = [...trackDivisions];
    newDivs[trackIndex] = newDivision;
    setTrackDivisions(newDivs);
    
    // Resize sequence array for this track
    const newTrackSequence = new Array(newDivision).fill(false);
    // Copy existing steps if possible
    for (let i = 0; i < Math.min(sequence.current[trackIndex].length, newDivision); i++) {
      newTrackSequence[i] = sequence.current[trackIndex][i];
    }
    sequence.current[trackIndex] = newTrackSequence;
  };

  const clearSequence = () => {
    sequence.current = sequence.current.map(track => track.fill(false));
  };

  const handleXYPad = (e: React.MouseEvent | React.TouchEvent) => {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    let clientX, clientY;
    
    if ('touches' in e) {
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else {
      clientX = (e as React.MouseEvent).clientX;
      clientY = (e as React.MouseEvent).clientY;
    }

    const x = clientX - rect.left;
    const y = clientY - rect.top;
    
    const valX = Math.max(0, Math.min(1, x / rect.width));
    const valY = Math.max(0, Math.min(1, 1 - y / rect.height));
    
    setDistortionLevel(valX);
    setReverbLevel(valY);
  };

  // --- p5.js Sketch ---

  useEffect(() => {
    const sketch = (p: p5) => {
      let cellSize = 0;
      let margin = 40;
      let gridWidth = 0;
      let gridHeight = 0;

      p.setup = () => {
        const container = canvasRef.current;
        if (container) {
          p.createCanvas(container.offsetWidth, container.offsetHeight).parent(container);
        }
        p.frameRate(60);
      };

      p.windowResized = () => {
        const container = canvasRef.current;
        if (container) {
          p.resizeCanvas(container.offsetWidth, container.offsetHeight);
        }
      };

      p.draw = () => {
        p.clear();
        
        // Calculate grid layout
        margin = 20;
        gridWidth = p.width - margin * 2;
        gridHeight = p.height - margin * 2;
        const rowHeight = gridHeight / 8;

        // Draw Digital Background Grid
        p.stroke(255, 0, 0, 10);
        p.strokeWeight(1);
        for (let i = 0; i <= 16; i++) {
          const x = margin + (i * gridWidth) / 16;
          p.line(x, margin, x, margin + gridHeight);
        }

        // Draw Grid
        for (let row = 0; row < 8; row++) {
          const cols = trackDivisions[row];
          const cellSize = gridWidth / cols;
          
          for (let col = 0; col < cols; col++) {
            const x = margin + col * cellSize;
            const y = margin + row * rowHeight;
            const isActive = sequence.current[row][col];
            
            if (isActive) {
              const colors = ['#ff0000', '#ff3333', '#ff6666', '#ff9999', '#cc0000', '#990000', '#660000', '#330000'];
              const baseColor = colors[row % colors.length];
              
              // Glow effect
              p.noStroke();
              p.fill(p.color(baseColor + '22'));
              p.rect(x + 1, y + 1, cellSize - 2, rowHeight - 2, 2);
              
              p.stroke(baseColor);
              p.strokeWeight(2);
              p.fill(baseColor);
              p.rect(x + 4, y + 4, cellSize - 8, rowHeight - 8, 1);
            } else {
              p.stroke(255, 0, 0, 30);
              p.strokeWeight(1);
              p.noFill();
              p.rect(x + 4, y + 4, cellSize - 8, rowHeight - 8, 1);
            }

            // Playhead highlight
            if (isPlaying && trackSteps.current[row] === col) {
              p.noStroke();
              p.fill(255, 255, 255, 150);
              p.rect(x + 2, y + 2, cellSize - 4, rowHeight - 4, 2);
            }
          }
        }
      };

      let isDragging = false;
      let lastCell = { row: -1, col: -1 };

      const handleInteraction = (forceToggle = false) => {
        gridWidth = p.width - margin * 2;
        gridHeight = p.height - margin * 2;
        const rowHeight = gridHeight / 8;

        const row = Math.floor((p.mouseY - margin) / rowHeight);
        if (row >= 0 && row < 8) {
          const cols = trackDivisions[row];
          const cellSize = gridWidth / cols;
          const col = Math.floor((p.mouseX - margin) / cellSize);

          if (col >= 0 && col < cols) {
            if (forceToggle || col !== lastCell.col || row !== lastCell.row) {
              sequence.current[row][col] = forceToggle ? !sequence.current[row][col] : true;
              lastCell = { row, col };
            }
          }
        }
      };

      const pAny = p as any;

      pAny.mousePressed = () => {
        isDragging = true;
        handleInteraction(true);
      };

      pAny.mouseReleased = () => {
        isDragging = false;
        lastCell = { row: -1, col: -1 };
      };

      pAny.mouseDragged = () => {
        if (isDragging) handleInteraction();
      };

      pAny.touchStarted = () => {
        isDragging = true;
        handleInteraction(true);
        return false;
      };

      pAny.touchEnded = () => {
        isDragging = false;
        lastCell = { row: -1, col: -1 };
        return false;
      };
      
      pAny.touchMoved = () => {
        if (isDragging) handleInteraction();
        return false;
      };
    };

    p5Instance.current = new p5(sketch);

    return () => {
      p5Instance.current?.remove();
    };
  }, [isPlaying, trackDivisions, genre, isLooperRecording, trackInstruments]); // Re-bind if play state, divisions, genre, looper or instruments change

  return (
    <div className="min-h-screen bg-[#020202] text-white flex flex-col font-sans selection:bg-red-500/30 p-2 md:p-4 overflow-x-hidden">
      
      {/* DJ CONTROLLER OUTER FRAME */}
      <div className="flex-1 max-w-[1400px] mx-auto w-full bg-[#1a1a1a] border-[12px] border-[#111] rounded-[4rem] shadow-[0_0_100px_rgba(0,0,0,0.8),inset_0_0_20px_rgba(255,255,255,0.05)] flex flex-col overflow-hidden relative">
        
        {/* TOP PANEL - LCD SCREEN & MASTER CONTROLS */}
        <header className="h-24 border-b-8 border-[#111] bg-[#0a0a0a] flex items-center justify-between px-8 relative overflow-hidden">
          {/* LCD SCREEN STYLE */}
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(220,38,38,0.05)_0%,transparent_70%)] pointer-events-none" />
          
          <div className="flex items-center gap-4 z-10">
            <div className="flex flex-col">
              <h1 className="text-xl font-black tracking-tighter uppercase italic text-red-600 leading-none">DJ ROUGE</h1>
              <span className="text-[8px] font-bold text-white/30 tracking-[0.3em] uppercase">Pro Controller v2.0</span>
            </div>
            
            <div className="h-12 w-36 bg-[#001a00] border-2 border-green-900/30 rounded-lg flex flex-col items-center justify-center shadow-[inset_0_0_15px_rgba(0,255,0,0.1)]">
              <div className="flex items-center gap-1 text-green-500 font-mono text-[10px]">
                <Activity className="w-2.5 h-2.5 animate-pulse" />
                <span className="uppercase tracking-widest">Ready</span>
              </div>
              <div className="text-lg font-mono text-green-400 tracking-widest">
                {bpm} <span className="text-[8px]">BPM</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-6 z-10">
            {/* Master Play/Stop */}
            <div className="flex items-center gap-3">
              <div className="flex flex-col items-center gap-1">
                <button
                  onClick={togglePlay}
                  className={`w-16 h-16 rounded-full flex items-center justify-center transition-all transform active:scale-90 border-4 ${
                    isPlaying 
                      ? 'bg-white text-black shadow-[0_0_30px_rgba(255,255,255,0.2)]' 
                      : 'bg-red-700 border-red-900 text-white shadow-[0_0_30px_rgba(220,38,38,0.3)]'
                  }`}
                >
                  {isPlaying ? <Square className="w-6 h-6 fill-current" /> : <Play className="w-6 h-6 fill-current ml-1" />}
                </button>
                <span className="text-[7px] font-black text-white/40 uppercase tracking-widest">Play</span>
              </div>
            </div>

            {/* Master BPM Slider */}
            <div className="flex flex-col items-center gap-1">
              <div className="h-16 w-10 bg-[#111] rounded-lg border border-white/5 flex flex-col items-center py-1 relative">
                <input
                  type="range"
                  min="60"
                  max="200"
                  value={bpm}
                  onChange={(e) => setBpm(parseInt(e.target.value))}
                  className="absolute inset-0 opacity-0 cursor-pointer z-10"
                  style={{ writingMode: 'vertical-lr', direction: 'rtl' }}
                />
                <div className="flex-1 w-1 bg-red-900/30 rounded-full relative">
                  <div 
                    className="absolute left-1/2 -translate-x-1/2 w-5 h-2 bg-zinc-700 border border-zinc-500 rounded-sm shadow-md"
                    style={{ bottom: `${((bpm - 60) / 140) * 100}%` }}
                  />
                </div>
              </div>
              <span className="text-[7px] font-black text-white/40 uppercase tracking-widest">Tempo</span>
            </div>
          </div>
        </header>

        {/* MAIN BODY - DECKS & MIXER */}
        <div className="flex-1 flex overflow-hidden">
          
          {/* LEFT DECK - JOG WHEEL A & PRESETS */}
          <aside className="w-56 border-r-8 border-[#111] bg-[#121212] p-4 flex flex-col gap-6 items-center">
            {/* Jog Wheel A (Visual) */}
            <div 
              onMouseDown={handleScratch}
              onMouseMove={(e) => e.buttons === 1 && handleScratch()}
              onTouchMove={handleScratch}
              className="w-36 h-36 rounded-full bg-[#0a0a0a] border-8 border-[#1a1a1a] shadow-[0_0_40px_rgba(0,0,0,0.5),inset_0_0_20px_rgba(255,255,255,0.02)] flex items-center justify-center relative group cursor-pointer active:scale-95 transition-transform"
            >
              <div className={`w-28 h-28 rounded-full border-2 border-white/5 flex items-center justify-center ${isPlaying ? 'animate-spin-slow' : ''}`}>
                <div className="w-1 h-8 bg-red-600 absolute top-3 rounded-full" />
                <Disc className="w-12 h-12 text-white/10" />
              </div>
              <div className="absolute -top-2 left-1/2 -translate-x-1/2 bg-red-600 px-2 py-0.5 rounded text-[7px] font-black italic">DECK A</div>
            </div>

            {/* Styles / Presets */}
            <div className="w-full flex flex-col gap-3">
              <h3 className="text-[9px] font-black text-red-500 uppercase tracking-[0.2em] text-center mb-2">Genre Select</h3>
              {['techno', 'reggae', 'custom'].map((s) => (
                <button
                  key={s}
                  onClick={() => s === 'custom' ? (setGenre('custom'), clearSequence()) : applyPreset(s as any)}
                  className={`py-3 rounded-lg text-[10px] font-black transition-all border-2 uppercase ${
                    genre === s 
                      ? 'bg-red-600 border-red-400 text-white shadow-[0_0_15px_rgba(220,38,38,0.3)]' 
                      : 'bg-black border-white/5 text-white/40 hover:border-red-500/50'
                  }`}
                >
                  {s === 'custom' ? 'Style Libre' : s}
                </button>
              ))}
            </div>
          </aside>

          {/* CENTRAL MIXER - SEQUENCER DISPLAY */}
          <div className="flex-1 bg-[#080808] flex flex-col relative">
            {/* VU METERS (Visual) */}
            <div className="absolute left-4 top-1/2 -translate-y-1/2 flex gap-1 h-48">
              {[...Array(12)].map((_, i) => (
                <div key={i} className="w-1 h-full bg-zinc-900 rounded-full overflow-hidden flex flex-col-reverse">
                  <div 
                    className={`w-full transition-all duration-100 ${i > 9 ? 'bg-red-500' : i > 7 ? 'bg-yellow-500' : 'bg-green-500'}`}
                    style={{ height: isPlaying ? `${Math.random() * 100}%` : '0%' }}
                  />
                </div>
              ))}
            </div>

            <div className="flex-1 flex flex-col p-4 gap-4">
              {/* Sequencer Screen */}
              <div className="flex-1 bg-[#000] border-2 border-[#222] rounded-xl shadow-[inset_0_0_50px_rgba(0,0,0,1)] relative overflow-hidden flex flex-col">
                <div className="absolute inset-0 bg-[linear-gradient(rgba(18,16,16,0)_50%,rgba(0,0,0,0.25)_50%),linear-gradient(90deg,rgba(255,0,0,0.06),rgba(0,255,0,0.02),rgba(0,0,255,0.06))] bg-[length:100%_2px,3px_100%] pointer-events-none z-20" />
                
                <div className="flex-1 flex gap-3 p-3">
                  {/* Track Icons Column */}
                  <div className="flex flex-col justify-around py-1 gap-1 z-10">
                    {trackInstruments.map((instId, i) => (
                      <div key={i} className="relative group/inst">
                        <div className="w-8 h-8 rounded bg-zinc-900/80 border border-white/10 flex flex-col items-center justify-center hover:border-red-500 transition-all cursor-pointer">
                          <select
                            value={instId}
                            onChange={(e) => {
                              const newInsts = [...trackInstruments];
                              newInsts[i] = e.target.value;
                              setTrackInstruments(newInsts);
                            }}
                            className="absolute inset-0 opacity-0 cursor-pointer z-20"
                          >
                            {['Batterie', 'Basse', 'Guitare', 'Techno', 'Reggae'].map(cat => (
                              <optgroup key={cat} label={cat}>
                                {INSTRUMENTS.filter(ins => ins.category === cat).map(ins => (
                                  <option key={ins.id} value={ins.id}>{ins.name}</option>
                                ))}
                              </optgroup>
                            ))}
                          </select>
                          <div className="scale-75">
                            {INSTRUMENTS.find(ins => ins.id === instId)?.icon}
                          </div>
                          <span className="text-[4px] font-black uppercase text-white/30 mt-0.5 truncate w-full text-center px-1">
                            {INSTRUMENTS.find(ins => ins.id === instId)?.name}
                          </span>
                        </div>
                        <select
                          value={trackDivisions[i]}
                          onChange={(e) => handleDivisionChange(i, parseInt(e.target.value))}
                          className="absolute -right-10 top-1/2 -translate-y-1/2 bg-black/60 text-[6px] font-black text-red-500 border border-red-900/30 rounded px-1 outline-none"
                        >
                          <option value={16}>1/16</option>
                          <option value={12}>1/8t</option>
                          <option value={8}>1/8</option>
                        </select>
                      </div>
                    ))}
                  </div>

                  {/* The Grid Canvas */}
                  <div className="flex-1 relative">
                    <div 
                      ref={canvasRef} 
                      className="w-full h-full touch-none"
                      style={{ touchAction: 'none' }}
                    />
                  </div>
                </div>
              </div>

              {/* Performance Pads (MPC Style Grid) */}
              <div className="grid grid-cols-4 grid-rows-2 gap-3 h-36">
                {trackInstruments.map((instId, i) => {
                  const inst = INSTRUMENTS.find(ins => ins.id === instId);
                  return (
                    <button
                      key={i}
                      onMouseDown={() => triggerLive(i)}
                      onTouchStart={(e) => { e.preventDefault(); triggerLive(i); }}
                      className="bg-zinc-800 border-b-4 border-zinc-950 rounded-xl flex flex-col items-center justify-center gap-1 transition-all active:translate-y-1 active:border-b-0 active:bg-red-600 group relative overflow-hidden"
                    >
                      <div className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-red-900 group-active:bg-white shadow-[0_0_8px_rgba(255,0,0,0.5)]" />
                      <div className="text-white/40 group-active:text-white scale-100">
                        {inst?.icon}
                      </div>
                      <span className="text-[6px] font-black text-white/20 group-active:text-white uppercase truncate w-full px-2 text-center">
                        {inst?.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* RIGHT DECK - JOG WHEEL B & EFFECTS */}
          <aside className="w-56 border-l-8 border-[#111] bg-[#121212] p-4 flex flex-col gap-6 items-center">
            {/* Jog Wheel B (Visual) */}
            <div 
              onMouseDown={handleScratch}
              onMouseMove={(e) => e.buttons === 1 && handleScratch()}
              onTouchMove={handleScratch}
              className="w-36 h-36 rounded-full bg-[#0a0a0a] border-8 border-[#1a1a1a] shadow-[0_0_40px_rgba(0,0,0,0.5),inset_0_0_20px_rgba(255,255,255,0.02)] flex items-center justify-center relative group cursor-pointer active:scale-95 transition-transform"
            >
              <div className={`w-28 h-28 rounded-full border-2 border-white/5 flex items-center justify-center ${isPlaying ? 'animate-spin-slow' : ''}`}>
                <div className="w-1 h-8 bg-indigo-600 absolute top-3 rounded-full" />
                <Disc className="w-12 h-12 text-white/10" />
              </div>
              <div className="absolute -top-2 left-1/2 -translate-x-1/2 bg-indigo-600 px-2 py-0.5 rounded text-[7px] font-black italic">DECK B</div>
            </div>

            {/* Mixer Effects Section */}
            <div className="w-full flex flex-col gap-4">
              <h3 className="text-[9px] font-black text-indigo-500 uppercase tracking-[0.2em] text-center mb-1">FX & Loop</h3>
              
              {/* XY PAD */}
              <div className="flex flex-col gap-1.5">
                <div className="flex justify-between items-center px-1">
                  <span className="text-[7px] font-black text-white/40 uppercase">XY PAD</span>
                  <div className="flex gap-1.5">
                    <span className="text-[6px] font-mono text-red-500">D:{Math.round(distortionLevel*100)}%</span>
                    <span className="text-[6px] font-mono text-indigo-500">R:{Math.round(reverbLevel*100)}%</span>
                  </div>
                </div>
                <div 
                  onMouseDown={(e) => { e.buttons === 1 && handleXYPad(e); }}
                  onMouseMove={(e) => { e.buttons === 1 && handleXYPad(e); }}
                  onTouchMove={(e) => handleXYPad(e)}
                  className="w-full aspect-square bg-black border-2 border-white/10 rounded-xl relative cursor-crosshair overflow-hidden group/pad"
                >
                  <div className="absolute inset-0 opacity-10 pointer-events-none">
                    <div className="absolute inset-0 flex items-center justify-center">
                      <div className="w-full h-px bg-white/20" />
                      <div className="h-full w-px bg-white/20 absolute" />
                    </div>
                  </div>
                  {/* Crosshair Dot */}
                  <div 
                    className="absolute w-4 h-4 -ml-2 -mt-2 border-2 border-white rounded-full pointer-events-none shadow-[0_0_10px_rgba(255,255,255,0.5)] transition-all duration-75"
                    style={{ left: `${distortionLevel * 100}%`, top: `${(1 - reverbLevel) * 100}%` }}
                  >
                    <div className="absolute inset-0 flex items-center justify-center">
                      <div className="w-0.5 h-0.5 bg-white rounded-full" />
                    </div>
                  </div>
                </div>
              </div>

              {/* Loop Controls */}
              <div className="grid grid-cols-2 gap-2">
                <button 
                  onClick={() => setIsLooping(!isLooping)}
                  className={`py-2 rounded-lg border-2 transition-all flex flex-col items-center justify-center gap-0.5 ${isLooping ? 'bg-green-600 border-green-400' : 'bg-black border-white/5 opacity-50'}`}
                >
                  <Play className={`w-3 h-3 ${isLooping ? 'text-white' : 'text-zinc-700'}`} />
                  <span className="text-[7px] font-black uppercase">Play Loop</span>
                </button>

                <button 
                  onClick={() => setIsLooperRecording(!isLooperRecording)}
                  className={`py-2 rounded-lg border-2 transition-all flex flex-col items-center justify-center gap-0.5 ${isLooperRecording ? 'bg-red-600 border-red-400 animate-pulse' : 'bg-black border-white/5'}`}
                >
                  <Mic2 className={`w-3 h-3 ${isLooperRecording ? 'text-white' : 'text-zinc-700'}`} />
                  <span className="text-[7px] font-black uppercase">Rec Loop</span>
                </button>
              </div>

              <button 
                onClick={clearSequence}
                className="w-full py-3 rounded-xl bg-zinc-900 border border-white/5 text-[9px] font-black text-white/40 hover:text-red-500 transition-all flex items-center justify-center gap-2"
              >
                <Trash2 className="w-3 h-3" /> CLEAR ALL
              </button>

              {/* Master Volume (Visual) */}
              <div className="mt-4 flex flex-col items-center gap-2">
                <div className="w-full h-1.5 bg-zinc-900 rounded-full overflow-hidden">
                  <div className="w-3/4 h-full bg-gradient-to-r from-green-500 via-yellow-500 to-red-500" />
                </div>
                <div className="flex items-center gap-2 text-white/20">
                  <Volume2 className="w-3 h-3" />
                  <span className="text-[8px] font-black uppercase">Master Out</span>
                </div>
              </div>
            </div>
          </aside>
        </div>

        {/* FOOTER - INFO & STATUS */}
        <footer className="h-10 bg-[#0a0a0a] border-t-8 border-[#111] flex items-center justify-between px-8 text-[8px] font-bold text-white/20 uppercase tracking-widest">
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1"><Activity className="w-3 h-3" /> Engine: WebAudio v3</span>
            <span className="flex items-center gap-1"><Settings2 className="w-3 h-3" /> Buffer: 1024ms</span>
          </div>
          <div className="flex items-center gap-4">
            <span className="text-red-600/50">● Recording Enabled</span>
            <span className="flex items-center gap-1"><Info className="w-3 h-3" /> Help: Click grid to sequence</span>
          </div>
        </footer>
      </div>
    </div>
  );
}
