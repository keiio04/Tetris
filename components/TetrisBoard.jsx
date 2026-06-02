"use client";

import React, { useEffect, useRef, useState } from 'react';
import { Tetris } from '../utils/tetris.js';
import { musicPlayer } from '../utils/music.js';

export default function TetrisBoard({ isMultiplayer, socket, roomCode, onGameOver, playerNum, onExit, setBgVolume, controlMusic }) {
    const gameCanvasRef = useRef(null);
    const nextCanvasRef = useRef(null);
    const holdCanvasRef = useRef(null);
    const opponentCanvasRef = useRef(null);

    const [score, setScore] = useState(0);
    const [level, setLevel] = useState(1);
    const [lines, setLines] = useState(0);
    const [gameState, setGameState] = useState(isMultiplayer ? 'waiting' : 'starting'); // waiting, starting, countdown, playing, paused, gameover
    const [winner, setWinner] = useState(null);
    const [bootState, setBootState] = useState('hidden'); // hidden, booting, opening
    const [countdown, setCountdown] = useState(null);
    const [highScore, setHighScore] = useState(() => {
        if (typeof window !== 'undefined') {
            return parseInt(localStorage.getItem('tetris_highscore') || '0');
        }
        return 0;
    });
    const [isNewRecord, setIsNewRecord] = useState(false);
    const scoreRef2 = useRef(0); // track current score for game over comparison

    // Dummy elements for the vanilla Tetris class to update text (since we didn't rewrite the class to use React state)
    // In a full rewrite, Tetris would trigger events, but for speed we'll give it mock DOM nodes.
    const scoreRef = useRef(null);
    const levelRef = useRef(null);
    const linesRef = useRef(null);
    
    const gameRef = useRef(null);

    useEffect(() => {
        if (!gameCanvasRef.current) return;

        const ctx = gameCanvasRef.current.getContext('2d');
        const nextCtx = nextCanvasRef.current.getContext('2d');
        const holdCtx = holdCanvasRef.current.getContext('2d');

        // Create mock DOM elements to capture score updates from the engine
        scoreRef.current = document.createElement('span');
        levelRef.current = document.createElement('span');
        linesRef.current = document.createElement('span');

        const game = new Tetris(ctx, nextCtx, holdCtx, scoreRef.current, levelRef.current, linesRef.current);
        gameRef.current = game;

        // Custom observer to sync Vanilla JS DOM updates to React state
        const observer = new MutationObserver(() => {
            const newScore = parseInt(scoreRef.current.innerText.replace(/,/g, '') || '0');
            setScore(newScore);
            scoreRef2.current = newScore;
            setLevel(parseInt(levelRef.current.innerText || '1'));
            setLines(parseInt(linesRef.current.innerText || '0'));
        });

        observer.observe(scoreRef.current, { childList: true, characterData: true, subtree: true });
        observer.observe(levelRef.current, { childList: true, characterData: true, subtree: true });
        observer.observe(linesRef.current, { childList: true, characterData: true, subtree: true });

        // Input handling with DAS/ARR
        const keysPressed = {};
        let keyLoopId;

        const handleKeyDown = (e) => {
            if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'c', 'C', 'z', 'Z', 'x', 'X', 'p', 'P', 'Escape'].includes(e.key)) {
                if (e.key !== 'p' && e.key !== 'P' && e.key !== 'Escape') e.preventDefault();
            }

            if (game.gameOver || game.paused) {
                if (['p', 'P', 'Escape'].includes(e.key) && !game.gameOver && !isMultiplayer) {
                    game.resume();
                    setGameState('playing');
                }
                return;
            }

            // One-off actions
            if (e.key === 'ArrowUp' || e.key === 'x' || e.key === 'X') {
                game.rotate();
                game.draw();
            } else if (e.key === 'z' || e.key === 'Z') {
                game.rotateCounterClockwise();
                game.draw();
            } else if (e.key === ' ') {
                game.hardDrop();
                game.draw();
            } else if (e.key === 'c' || e.key === 'C') {
                game.hold();
                game.draw();
            } else if (['p', 'P', 'Escape'].includes(e.key)) {
                if (!isMultiplayer) {
                    game.pause();
                    setGameState('paused');
                }
            }

            // Continuous actions (DAS/ARR tracking)
            if (e.key === 'ArrowLeft' && !keysPressed['ArrowLeft']) {
                keysPressed['ArrowLeft'] = {
                    startTime: performance.now(),
                    lastRepeat: performance.now(),
                    state: 'das'
                };
                game.moveLeft();
                game.draw();
            }
            if (e.key === 'ArrowRight' && !keysPressed['ArrowRight']) {
                keysPressed['ArrowRight'] = {
                    startTime: performance.now(),
                    lastRepeat: performance.now(),
                    state: 'das'
                };
                game.moveRight();
                game.draw();
            }
            if (e.key === 'ArrowDown' && !keysPressed['ArrowDown']) {
                keysPressed['ArrowDown'] = {
                    startTime: performance.now(),
                    lastRepeat: performance.now(),
                    state: 'arr'
                };
                game.moveDown();
                game.draw();
            }
        };

        const handleKeyUp = (e) => {
            if (['ArrowLeft', 'ArrowRight', 'ArrowDown'].includes(e.key)) {
                delete keysPressed[e.key];
            }
        };

        const processKeys = () => {
            if (game.gameOver || game.paused) {
                keyLoopId = requestAnimationFrame(processKeys);
                return;
            }

            const now = performance.now();
            const DAS_DELAY = 160;   // ms before repeat starts
            const ARR_SPEED = 30;    // ms per step during ARR
            const SOFT_DROP_ARR = 20; // ms per soft drop step

            let drawn = false;

            // Process Left
            if (keysPressed['ArrowLeft'] && !keysPressed['ArrowRight']) {
                const kp = keysPressed['ArrowLeft'];
                const elapsed = now - kp.startTime;
                if (kp.state === 'das') {
                    if (elapsed >= DAS_DELAY) {
                        kp.state = 'arr';
                        kp.lastRepeat = now;
                        game.moveLeft();
                        drawn = true;
                    }
                } else if (kp.state === 'arr') {
                    const steps = Math.floor((now - kp.lastRepeat) / ARR_SPEED);
                    if (steps > 0) {
                        for (let i = 0; i < steps; i++) {
                            game.moveLeft();
                        }
                        kp.lastRepeat = kp.lastRepeat + steps * ARR_SPEED;
                        drawn = true;
                    }
                }
            }

            // Process Right
            if (keysPressed['ArrowRight'] && !keysPressed['ArrowLeft']) {
                const kp = keysPressed['ArrowRight'];
                const elapsed = now - kp.startTime;
                if (kp.state === 'das') {
                    if (elapsed >= DAS_DELAY) {
                        kp.state = 'arr';
                        kp.lastRepeat = now;
                        game.moveRight();
                        drawn = true;
                    }
                } else if (kp.state === 'arr') {
                    const steps = Math.floor((now - kp.lastRepeat) / ARR_SPEED);
                    if (steps > 0) {
                        for (let i = 0; i < steps; i++) {
                            game.moveRight();
                        }
                        kp.lastRepeat = kp.lastRepeat + steps * ARR_SPEED;
                        drawn = true;
                    }
                }
            }

            // Process Soft Drop
            if (keysPressed['ArrowDown']) {
                const kp = keysPressed['ArrowDown'];
                const steps = Math.floor((now - kp.lastRepeat) / SOFT_DROP_ARR);
                if (steps > 0) {
                    for (let i = 0; i < steps; i++) {
                        game.moveDown();
                    }
                    kp.lastRepeat = kp.lastRepeat + steps * SOFT_DROP_ARR;
                    drawn = true;
                }
            }

            if (drawn) {
                game.draw();
            }

            keyLoopId = requestAnimationFrame(processKeys);
        };
        keyLoopId = requestAnimationFrame(processKeys);

        const handleMouseMove = (e) => {
            if (game.gameOver || game.paused || !game.currentPiece) return;
            const rect = gameCanvasRef.current.getBoundingClientRect();
            const mouseX = e.clientX - rect.left;
            const actualWidth = rect.width;
            const scale = 300 / actualWidth; // internal width is 300
            const internalX = mouseX * scale;
            
            const blockSize = 30;
            let targetCol = Math.floor(internalX / blockSize);
            targetCol = Math.max(0, Math.min(9, targetCol)); // Clamp to valid columns
            
            game.setTargetX(targetCol);
            game.draw();
        };

        const handleMouseDown = (e) => {
            if (game.gameOver || game.paused || e.button !== 0) return;
            game.hardDrop();
            game.draw();
        };

        const handleContextMenu = (e) => {
            e.preventDefault();
            if (game.gameOver || game.paused) return;
            game.rotate();
            game.draw();
        };

        const handleWheel = (e) => {
            if (game.gameOver || game.paused) return;
            if (e.deltaY < 0) {
                game.rotate(); // Scroll up -> Clockwise
            } else {
                game.rotateCounterClockwise(); // Scroll down -> Counter-Clockwise
            }
            game.draw();
        };

        const handleHoldClick = () => {
            if (game.gameOver || game.paused) return;
            game.hold();
            game.draw();
        };

        document.addEventListener('keydown', handleKeyDown);
        document.addEventListener('keyup', handleKeyUp);
        gameCanvasRef.current.addEventListener('mousemove', handleMouseMove);
        gameCanvasRef.current.addEventListener('mousedown', handleMouseDown);
        gameCanvasRef.current.addEventListener('contextmenu', handleContextMenu);
        gameCanvasRef.current.addEventListener('wheel', handleWheel, { passive: true });
        
        if (holdCanvasRef.current) {
            holdCanvasRef.current.style.cursor = 'pointer';
            holdCanvasRef.current.addEventListener('click', handleHoldClick);
        }

        // Multiplayer Hooks
        game.onGameOver = () => {
            setGameState('gameover');
            musicPlayer.playGameOverSound();
            // Check high score for solo
            if (!isMultiplayer) {
                const finalScore = scoreRef2.current;
                setScore(finalScore);
                setHighScore(prev => {
                    if (finalScore > prev) {
                        localStorage.setItem('tetris_highscore', finalScore);
                        setIsNewRecord(true);
                        return finalScore;
                    }
                    return prev;
                });
            }
            if (isMultiplayer && socket) {
                socket.emit('game_over');
                setWinner('OPPONENT WINS');
            }
        };

        if (isMultiplayer && socket) {
            game.onGridChange = (grid) => socket.emit('grid_update', grid);
            game.onLinesCleared = (l) => {
                if (l >= 2) {
                    const garbage = l === 4 ? 4 : l - 1;
                    socket.emit('send_garbage', garbage);
                }
            };
        }

        if (!isMultiplayer) {
            startGame();
        }

        return () => {
            observer.disconnect();
            document.removeEventListener('keydown', handleKeyDown);
            document.removeEventListener('keyup', handleKeyUp);
            cancelAnimationFrame(keyLoopId);
            if (gameCanvasRef.current) {
                gameCanvasRef.current.removeEventListener('mousemove', handleMouseMove);
                gameCanvasRef.current.removeEventListener('mousedown', handleMouseDown);
                gameCanvasRef.current.removeEventListener('contextmenu', handleContextMenu);
                gameCanvasRef.current.removeEventListener('wheel', handleWheel);
            }
            if (holdCanvasRef.current) {
                holdCanvasRef.current.removeEventListener('click', handleHoldClick);
            }
            if (game.animationId) cancelAnimationFrame(game.animationId);
        };
    }, [isMultiplayer, socket]);

    useEffect(() => {
        if (isMultiplayer && socket) {
            const handleOpponentGrid = (gridData) => {
                if (!opponentCanvasRef.current) return;
                const ctx = opponentCanvasRef.current.getContext('2d');
                ctx.clearRect(0, 0, 300, 600);
                for (let r = 0; r < 20; r++) {
                    for (let c = 0; c < 10; c++) {
                        if (gridData[r] && gridData[r][c]) {
                            const block = gridData[r][c];
                            ctx.fillStyle = block.color;
                            ctx.shadowBlur = 10;
                            ctx.shadowColor = block.glow;
                            ctx.fillRect(c * 30 + 1, r * 30 + 1, 28, 28);
                        }
                    }
                }
            };

            const handleGarbage = (lines) => gameRef.current?.addGarbageLines(lines);
            const handleGameOver = () => {
                gameRef.current.gameOver = true;
                setGameState('gameover');
                musicPlayer.playGameOverSound();
                setWinner('YOU WIN!');
            };
            const handleDisconnect = () => {
                gameRef.current.gameOver = true;
                setGameState('gameover');
                setWinner('OPPONENT DISCONNECTED');
            };

            socket.on('opponent_grid', handleOpponentGrid);
            socket.on('receive_garbage', handleGarbage);
            socket.on('opponent_game_over', handleGameOver);
            socket.on('opponent_disconnected', handleDisconnect);

            return () => {
                socket.off('opponent_grid', handleOpponentGrid);
                socket.off('receive_garbage', handleGarbage);
                socket.off('opponent_game_over', handleGameOver);
                socket.off('opponent_disconnected', handleDisconnect);
            };
        }
    }, [isMultiplayer, socket]);

    const triggerBoot = (onComplete) => {
        setBootState('booting');
        setTimeout(() => {
            setBootState('opening');
            setTimeout(() => {
                setBootState('hidden');
                if (onComplete) onComplete();
            }, 800);
        }, 50);
    };

    const startGame = () => {
        setIsNewRecord(false);
        if (controlMusic) controlMusic('pause'); // Pause music during countdown
        triggerBoot(() => {
            setGameState('countdown');
            setCountdown(3);
            musicPlayer.playCountdownBeep(false);
            setTimeout(() => { setCountdown(2); musicPlayer.playCountdownBeep(false); }, 1000);
            setTimeout(() => { setCountdown(1); musicPlayer.playCountdownBeep(false); }, 2000);
            setTimeout(() => {
                setCountdown('GO!');
                musicPlayer.playCountdownBeep(true);
                setTimeout(() => {
                    setCountdown(null);
                    setGameState('playing');
                    if (controlMusic) controlMusic('play'); // Start Ben&Ben music
                    gameRef.current.start();
                }, 500);
            }, 3000);
        });
    };

    return (
        <div className="flex flex-col items-center justify-center min-h-screen text-white bg-slate-950 font-sans p-4">
            {/* GAME BOOT OVERLAY */}
            <div id="game-boot-overlay" className={`${bootState === 'hidden' ? 'hidden' : ''} ${bootState === 'opening' ? 'open' : ''}`}>
                <div className="shutter left-shutter"></div>
                <div className="shutter right-shutter"></div>
                <div className="boot-content">
                    <h1 className="boot-text">TETRIS</h1>
                    <div className="boot-scanner"></div>
                    <p className="text-cyan-400 font-bold tracking-widest text-sm mt-4">INITIALIZING SYSTEM...</p>
                </div>
            </div>

            {gameState === 'waiting' && isMultiplayer && (
                <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm flex flex-col items-center justify-center z-50">
                    <div className="mb-8 text-2xl font-bold text-pink-500 animate-pulse">
                        WAITING FOR OPPONENT... (Room: {roomCode})
                    </div>
                </div>
            )}

            {gameState === 'countdown' && (
                <div className="absolute inset-0 bg-slate-950/40 backdrop-blur-sm flex items-center justify-center z-40 pointer-events-none">
                    <h1 className="text-9xl font-black text-cyan-400 drop-shadow-[0_0_30px_rgba(0,210,255,0.8)] animate-bounce">
                        {countdown}
                    </h1>
                </div>
            )}

            <div className={`flex flex-col md:flex-row gap-8 ${gameState === 'starting' || gameState === 'waiting' || gameState === 'countdown' ? 'opacity-50 pointer-events-none' : ''} transition-opacity duration-500`}>
                
                {/* YOUR BOARD */}
                <div className="flex gap-4">
                    <div className="flex flex-col gap-4">
                        <div className="bg-slate-900/80 p-4 rounded-xl border border-slate-700 backdrop-blur flex flex-col items-center shadow-lg">
                            <h3 className="text-sm text-slate-400 mb-2 font-bold tracking-widest">HOLD</h3>
                            <canvas ref={holdCanvasRef} width={80} height={80} className="bg-black/40 rounded"></canvas>
                        </div>
                        <div className="mt-auto bg-slate-900/80 p-4 rounded-xl border border-slate-700 text-xs text-slate-400">
                            <p className="text-white font-bold mb-2">Controls:</p>
                            <p>Mouse Move: Move & Auto-Rotate</p>
                            <p>Left Click / Space: Hard Drop</p>
                            <p>Right Click: Rotate</p>
                            <p>Click HOLD Box / C: Hold Piece</p>
                            <p>Arrow Keys: Classic Move</p>
                        </div>
                    </div>

                    <div className="relative p-2 bg-white/5 border border-white/10 rounded-xl">
                        {isMultiplayer && <h3 className="absolute -top-8 w-full text-center text-cyan-400 font-bold tracking-widest">YOU</h3>}
                        <canvas 
                            ref={gameCanvasRef} 
                            width={300} 
                            height={600} 
                            className="w-full max-w-[300px] aspect-[1/2] bg-[#0b0e14] border-2 border-slate-700 rounded-lg shadow-[0_0_20px_rgba(0,210,255,0.1),inset_0_0_20px_rgba(0,0,0,0.8)]"
                            style={{
                                backgroundImage: `linear-gradient(rgba(255, 255, 255, 0.03) 1px, transparent 1px), linear-gradient(90deg, rgba(255, 255, 255, 0.03) 1px, transparent 1px)`,
                                backgroundSize: '30px 30px'
                            }}
                        ></canvas>
                        <div id="floating-text-container" className="absolute top-0 left-0 w-full h-full pointer-events-none overflow-hidden"></div>
                    </div>

                    <div className="flex flex-col gap-4">
                        <div className="bg-slate-900/80 p-4 rounded-xl border border-slate-700 backdrop-blur flex flex-col items-center shadow-lg">
                            <h3 className="text-sm text-slate-400 mb-2 font-bold tracking-widest">NEXT</h3>
                            <canvas ref={nextCanvasRef} width={80} height={240} className="bg-black/40 rounded"></canvas>
                        </div>
                        <div className="bg-slate-900/80 p-4 rounded-xl border border-slate-700 backdrop-blur flex flex-col items-center gap-4 shadow-lg">
                            <div className="text-center">
                                <div className="text-xs text-slate-400 mb-1">SCORE</div>
                                <div className="text-2xl font-black text-cyan-400 drop-shadow-[0_0_10px_rgba(0,210,255,0.6)]">{score.toLocaleString()}</div>
                            </div>
                            <div className="text-center">
                                <div className="text-xs text-slate-400 mb-1">BEST</div>
                                <div className="text-lg font-black text-yellow-400 drop-shadow-[0_0_8px_rgba(250,204,21,0.6)]">{highScore.toLocaleString()}</div>
                            </div>
                            <div className="text-center">
                                <div className="text-xs text-slate-400 mb-1">LEVEL</div>
                                <div className="text-xl font-bold text-white">{level}</div>
                            </div>
                            <div className="text-center">
                                <div className="text-xs text-slate-400 mb-1">LINES</div>
                                <div className="text-xl font-bold text-white">{lines}</div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* OPPONENT BOARD (If Multiplayer) */}
                {isMultiplayer && (
                    <>
                        <div className="hidden md:flex items-center text-4xl font-black text-slate-600 px-4">VS</div>
                        <div className="relative p-2 bg-white/5 border border-white/10 rounded-xl transform md:scale-90 opacity-90">
                            <h3 className="absolute -top-8 w-full text-center text-pink-500 font-bold tracking-widest">OPPONENT</h3>
                            <canvas 
                                ref={opponentCanvasRef} 
                                width={300} 
                                height={600} 
                                className="w-full max-w-[300px] aspect-[1/2] bg-[#0b0e14] border-2 border-slate-700 rounded-lg shadow-[0_0_20px_rgba(255,38,165,0.1)]"
                                style={{
                                    backgroundImage: `linear-gradient(rgba(255, 255, 255, 0.03) 1px, transparent 1px), linear-gradient(90deg, rgba(255, 255, 255, 0.03) 1px, transparent 1px)`,
                                    backgroundSize: '30px 30px'
                                }}
                            ></canvas>
                        </div>
                    </>
                )}
            </div>

            {/* PAUSE OVERLAY */}
            {gameState === 'paused' && (
                <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm flex flex-col items-center justify-center z-50">
                    <h2 className="text-5xl font-black text-cyan-400 drop-shadow-[0_0_15px_rgba(0,210,255,0.6)] mb-8">PAUSED</h2>
                    <button onClick={() => { gameRef.current.resume(); setGameState('playing'); }} className="mb-4 px-8 py-3 bg-gradient-to-r from-cyan-400 to-blue-600 rounded text-white font-bold shadow-[0_0_15px_rgba(0,200,255,0.3)] hover:scale-105 transition">RESUME</button>
                    <button onClick={() => { if(onExit) onExit(); }} className="px-8 py-3 bg-white/5 border border-white/10 rounded hover:bg-white/10 transition">EXIT</button>
                </div>
            )}

            {/* GAME OVER OVERLAY */}
            {gameState === 'gameover' && (
                <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm flex flex-col items-center justify-center z-50">
                    <h2 className={`text-6xl font-black mb-8 ${winner?.includes('WIN') ? 'text-cyan-400 drop-shadow-[0_0_20px_rgba(0,210,255,0.8)]' : 'text-pink-500 drop-shadow-[0_0_20px_rgba(255,38,165,0.8)]'}`}>
                        {winner || 'GAME OVER'}
                    </h2>
                    {!isMultiplayer && (
                        <div className="bg-black/40 p-6 rounded-xl border border-white/10 mb-8 flex flex-col items-center w-72">
                            {isNewRecord && (
                                <div className="mb-3 px-4 py-1 bg-yellow-400/20 border border-yellow-400/50 rounded-full text-yellow-300 font-black text-sm tracking-widest animate-bounce">
                                    🏆 NEW RECORD!
                                </div>
                            )}
                            <div className="text-slate-400 text-sm mb-1">FINAL SCORE</div>
                            <div className="text-4xl text-cyan-400 font-black drop-shadow mb-4">{score.toLocaleString()}</div>
                            <div className="flex w-full justify-between border-t border-white/10 pt-4 mb-3">
                                <div className="text-center"><div className="text-xs text-slate-400">LEVEL</div><div className="text-lg">{level}</div></div>
                                <div className="text-center"><div className="text-xs text-slate-400">LINES</div><div className="text-lg">{lines}</div></div>
                            </div>
                            <div className="w-full border-t border-white/10 pt-3 text-center">
                                <div className="text-xs text-yellow-400/80 mb-1">BEST</div>
                                <div className="text-2xl font-black text-yellow-400 drop-shadow-[0_0_8px_rgba(250,204,21,0.5)]">{highScore.toLocaleString()}</div>
                            </div>
                        </div>
                    )}
                    <div className="flex gap-4">
                        {!isMultiplayer && <button onClick={startGame} className="px-8 py-3 bg-gradient-to-r from-cyan-400 to-blue-600 rounded text-white font-bold shadow-[0_0_15px_rgba(0,200,255,0.3)] hover:scale-105 transition">PLAY AGAIN</button>}
                        <button onClick={() => { 
                            if(onExit) onExit();
                        }} className="px-8 py-3 bg-white/5 border border-white/10 rounded hover:bg-white/10 transition">
                            {isMultiplayer ? 'LEAVE ROOM' : 'BACK TO MENU'}
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
