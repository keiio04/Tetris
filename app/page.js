"use client";

import { useState, useEffect, useRef } from 'react';
import TetrisBoard from '../components/TetrisBoard';
import { io } from 'socket.io-client';
import { musicPlayer } from '../utils/music.js';

export default function Home() {
    const [mode, setMode] = useState('menu'); // menu, solo, room, multiplayer
    const [socket, setSocket] = useState(null);
    const [roomCode, setRoomCode] = useState('');
    const [inputCode, setInputCode] = useState('');
    const [isMuted, setIsMuted] = useState(true);
    const [hasInteracted, setHasInteracted] = useState(false);
    const audioRef = useRef(null);

    const audioSrc = (mode === 'menu' || mode === 'room' || mode === 'multiplayer_menu') ? '/tetris-theme.mp3' : '/ben-and-ben.mp3';

    useEffect(() => {
        if (audioRef.current) {
            audioRef.current.volume = (mode === 'menu' || mode === 'room' || mode === 'multiplayer_menu') ? 1.0 : 0.15;
            audioRef.current.load();
            if (hasInteracted && !isMuted && (mode === 'menu' || mode === 'room' || mode === 'multiplayer_menu')) {
                audioRef.current.play().catch(e => console.log('Audio autoplay blocked'));
            }
        }
    }, [audioSrc, mode, hasInteracted, isMuted]);

    useEffect(() => {
        const handleInteraction = () => {
            if (audioRef.current && !hasInteracted) {
                audioRef.current.play().catch(e => console.log('Audio autoplay blocked'));
                setIsMuted(false);
                setHasInteracted(true);
            }
        };
        // Auto-play on first click anywhere
        if (!hasInteracted) {
            document.addEventListener('click', handleInteraction, { once: true });
        }
        
        return () => {
            document.removeEventListener('click', handleInteraction);
        };
    }, [hasInteracted]);

    const toggleMusic = (e) => {
        e.stopPropagation();
        setHasInteracted(true);
        if (audioRef.current) {
            if (isMuted) {
                audioRef.current.play();
            } else {
                audioRef.current.pause();
            }
            setIsMuted(!isMuted);
        }
    };

    const setBgVolume = (vol) => {
        if (audioRef.current) {
            audioRef.current.volume = vol;
        }
    };

    const controlMusic = (action) => {
        if (audioRef.current && !isMuted) {
            if (action === 'pause') audioRef.current.pause();
            if (action === 'play') audioRef.current.play().catch(e => console.log('Audio play blocked'));
        }
    };

    const startSolo = () => {
        setMode('solo');
    };

    const enterMultiplayerMenu = () => {
        setMode('multiplayer_menu');
    };

    const createRoom = () => {
        const code = Math.random().toString(36).substring(2, 6).toUpperCase();
        const newSocket = io('http://localhost:3001');
        setSocket(newSocket);
        
        newSocket.emit('create_room', code);
        
        newSocket.on('joined_room', (data) => {
            setRoomCode(data.roomCode);
            setMode('multiplayer');
        });
        
        newSocket.on('room_exists', () => {
            alert("Error creating room. Try again.");
            newSocket.disconnect();
            setSocket(null);
        });
    };

    const enterJoinRoom = () => {
        setMode('room');
        setInputCode('');
    };

    const joinRoom = () => {
        if (!inputCode.trim()) return;
        
        const newSocket = io('http://localhost:3001'); // Connect to Express backend
        setSocket(newSocket);
        
        newSocket.emit('join_room', inputCode.trim().toUpperCase());
        
        newSocket.on('joined_room', (data) => {
            setRoomCode(data.roomCode);
            setMode('multiplayer');
        });
        
        newSocket.on('room_not_found', () => {
            alert("Room not found! Check the code and try again.");
            newSocket.disconnect();
            setSocket(null);
        });
        
        newSocket.on('room_full', () => {
            alert("Room is full!");
            newSocket.disconnect();
            setSocket(null);
        });
    };

    const handleExit = () => {
        setMode('menu');
        if (socket) {
            socket.disconnect();
            setSocket(null);
        }
    };

    return (
        <div 
            className="flex flex-col items-center justify-center min-h-screen text-white p-4 relative overflow-hidden"
            style={mode === 'menu' || mode === 'room' ? { backgroundImage: "url('/bg.png')", backgroundSize: 'cover', backgroundPosition: 'center' } : {}}
        >
            <audio ref={audioRef} loop>
                <source src={audioSrc} type="audio/mpeg" />
            </audio>
            {(mode === 'menu' || mode === 'room' || mode === 'multiplayer_menu') && (
                <div className="absolute inset-0 bg-gradient-to-b from-slate-900/40 via-purple-900/20 to-slate-950/90 pointer-events-none" />
            )}

            <button 
                onClick={toggleMusic} 
                className="absolute top-4 right-4 z-50 p-3 bg-black/50 border border-white/20 rounded-full hover:bg-white/10 transition-colors backdrop-blur-md"
                title={isMuted ? "Play Music" : "Mute Music"}
            >
                {isMuted ? "🔇" : "🔊"}
            </button>

            {mode === 'menu' && (
                <div className="relative z-10 flex flex-col items-center max-w-md w-full bg-slate-900/30 p-12 rounded-[2rem] border border-white/20 shadow-[0_20px_70px_rgba(0,0,0,0.5),inset_0_0_0_1px_rgba(255,255,255,0.2)] backdrop-blur-2xl animate-fade-in-up hover:scale-[1.01] transition-transform duration-500">
                    <h1 className="text-[5.5rem] font-black mb-1 text-transparent bg-clip-text bg-gradient-to-br from-white via-cyan-300 to-blue-600 drop-shadow-[0_0_30px_rgba(0,210,255,0.8)] tracking-tighter">
                        TETRIS
                    </h1>
                    <p className="text-cyan-200/90 font-bold tracking-[0.4em] mb-12 text-xs text-center drop-shadow-md">CLASSIC. COMPETE. CONQUER.</p>
                    
                    <button onClick={startSolo} className="relative w-full mb-6 px-8 py-5 bg-gradient-to-r from-cyan-500 to-blue-600 rounded-2xl shadow-[0_0_30px_rgba(0,210,255,0.4)] hover:shadow-[0_0_40px_rgba(0,210,255,0.8)] hover:-translate-y-1 transition-all duration-300 font-black text-xl text-white flex items-center justify-center gap-4 overflow-hidden group border border-cyan-300/50">
                        <div className="absolute inset-0 bg-white/20 translate-y-[-100%] group-hover:translate-y-[100%] transition-transform duration-700 ease-in-out"></div>
                        <span className="text-3xl relative z-10 drop-shadow-lg">🎮</span> <span className="tracking-widest relative z-10 drop-shadow-lg">SOLO PLAY</span>
                    </button>
                    
                    <button onClick={enterMultiplayerMenu} className="relative w-full mb-2 px-8 py-5 bg-gradient-to-r from-pink-500 to-purple-600 rounded-2xl shadow-[0_0_30px_rgba(255,38,165,0.4)] hover:shadow-[0_0_40px_rgba(255,38,165,0.8)] hover:-translate-y-1 transition-all duration-300 font-black text-xl text-white flex items-center justify-center gap-4 overflow-hidden group border border-pink-300/50">
                        <div className="absolute inset-0 bg-white/20 translate-y-[-100%] group-hover:translate-y-[100%] transition-transform duration-700 ease-in-out"></div>
                        <span className="text-3xl relative z-10 drop-shadow-lg">🌐</span> <span className="tracking-widest relative z-10 drop-shadow-lg">MULTIPLAYER</span>
                    </button>
                </div>
            )}

            {mode === 'multiplayer_menu' && (
                <div className="relative z-10 flex flex-col items-center max-w-md w-full bg-slate-900/30 p-12 rounded-[2rem] border border-white/20 shadow-[0_20px_70px_rgba(0,0,0,0.5),inset_0_0_0_1px_rgba(255,255,255,0.2)] backdrop-blur-2xl animate-fade-in-up hover:scale-[1.01] transition-transform duration-500">
                    <h2 className="text-4xl font-black mb-10 text-transparent bg-clip-text bg-gradient-to-br from-white via-pink-400 to-purple-600 drop-shadow-[0_0_25px_rgba(255,38,165,0.8)] tracking-tight">MULTIPLAYER</h2>
                    
                    <button onClick={createRoom} className="relative w-full mb-6 px-8 py-5 bg-gradient-to-r from-pink-500 to-purple-600 rounded-2xl shadow-[0_0_30px_rgba(255,38,165,0.4)] hover:shadow-[0_0_40px_rgba(255,38,165,0.8)] hover:-translate-y-1 transition-all duration-300 font-black text-xl text-white flex items-center justify-center gap-4 overflow-hidden group border border-pink-300/50">
                        <div className="absolute inset-0 bg-white/20 translate-y-[-100%] group-hover:translate-y-[100%] transition-transform duration-700 ease-in-out"></div>
                        <span className="tracking-widest relative z-10 drop-shadow-lg">CREATE NEW ROOM</span>
                    </button>
                    
                    <button onClick={enterJoinRoom} className="relative w-full mb-6 px-8 py-5 bg-gradient-to-r from-cyan-500 to-blue-600 rounded-2xl shadow-[0_0_30px_rgba(0,210,255,0.4)] hover:shadow-[0_0_40px_rgba(0,210,255,0.8)] hover:-translate-y-1 transition-all duration-300 font-black text-xl text-white flex items-center justify-center gap-4 overflow-hidden group border border-cyan-300/50">
                        <div className="absolute inset-0 bg-white/20 translate-y-[-100%] group-hover:translate-y-[100%] transition-transform duration-700 ease-in-out"></div>
                        <span className="tracking-widest relative z-10 drop-shadow-lg">JOIN WITH CODE</span>
                    </button>

                    <button onClick={() => setMode('menu')} className="w-full px-6 py-4 text-slate-400 hover:text-white transition-colors font-bold tracking-widest text-sm uppercase group flex items-center justify-center gap-2">
                        <span className="group-hover:-translate-x-1 transition-transform">←</span> BACK TO MENU
                    </button>
                </div>
            )}

            {mode === 'room' && (
                <div className="relative z-10 flex flex-col items-center max-w-md w-full bg-slate-900/30 p-12 rounded-[2rem] border border-white/20 shadow-[0_20px_70px_rgba(0,0,0,0.5),inset_0_0_0_1px_rgba(255,255,255,0.2)] backdrop-blur-2xl animate-fade-in-up">
                    <h2 className="text-4xl font-black mb-10 text-transparent bg-clip-text bg-gradient-to-br from-white via-pink-400 to-purple-600 drop-shadow-[0_0_25px_rgba(255,38,165,0.8)] tracking-tight">JOIN ROOM</h2>
                    
                    <input 
                        type="text" 
                        value={inputCode} 
                        onChange={(e) => setInputCode(e.target.value.toUpperCase())}
                        placeholder="ENTER 4-LETTER CODE" 
                        className="w-full mb-8 p-5 rounded-2xl bg-black/60 border-2 border-slate-700 text-center text-3xl font-black text-white focus:outline-none focus:border-pink-500 focus:ring-4 focus:ring-pink-500/30 uppercase tracking-[0.3em] shadow-inner transition-all"
                        maxLength={4}
                    />
                    
                    <button onClick={joinRoom} className="relative w-full mb-6 px-8 py-5 bg-gradient-to-r from-cyan-500 to-blue-600 rounded-2xl shadow-[0_0_30px_rgba(0,210,255,0.4)] hover:shadow-[0_0_40px_rgba(0,210,255,0.8)] hover:-translate-y-1 transition-all duration-300 font-black text-xl text-white flex items-center justify-center gap-4 overflow-hidden group border border-cyan-300/50">
                        <div className="absolute inset-0 bg-white/20 translate-y-[-100%] group-hover:translate-y-[100%] transition-transform duration-700 ease-in-out"></div>
                        <span className="tracking-widest relative z-10 drop-shadow-lg">JOIN ROOM</span>
                    </button>
                    
                    <button onClick={() => setMode('multiplayer_menu')} className="w-full px-6 py-4 text-slate-400 hover:text-white transition-colors font-bold tracking-widest text-sm uppercase group flex items-center justify-center gap-2">
                        <span className="group-hover:-translate-x-1 transition-transform">←</span> BACK
                    </button>
                </div>
            )}

            {mode === 'solo' && <TetrisBoard isMultiplayer={false} onExit={handleExit} setBgVolume={setBgVolume} controlMusic={controlMusic} />}
            {mode === 'multiplayer' && <TetrisBoard isMultiplayer={true} socket={socket} roomCode={roomCode} onExit={handleExit} setBgVolume={setBgVolume} controlMusic={controlMusic} />}
        </div>
    );
}
