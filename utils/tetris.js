import { Piece, getRandomPieceType, KICK_DATA } from './piece.js';
import { musicPlayer } from './music.js';

const COLS = 10;
const ROWS = 20;
const BLOCK_SIZE = 30;

export class Tetris {
    constructor(ctx, nextCtx, holdCtx, scoreElement, levelElement, linesElement) {
        this.ctx = ctx;
        this.nextCtx = nextCtx;
        this.holdCtx = holdCtx;
        this.scoreElement = scoreElement;
        this.levelElement = levelElement;
        this.linesElement = linesElement;
        
        this.grid = this.getEmptyGrid();
        this.score = 0;
        this.lines = 0;
        this.level = 1;
        
        this.currentPiece = null;
        this.nextPiece = new Piece(getRandomPieceType());
        this.holdPiece = null;
        this.canHold = true;
        
        this.gameOver = false;
        this.paused = false;
        
        this.dropInterval = 1000;
        this.lastDropTime = 0;
        this.animationId = null;

        // Lock Delay Mechanics
        this.isLocking = false;
        this.lockStartTime = 0;
        this.lockResets = 0;
        this.maxLockResets = 15;

        // Callbacks for UI/Multiplayer updates
        this.onGameOver = null;
        this.onGridChange = null;
        this.onLinesCleared = null;
    }

    getEmptyGrid() {
        return Array.from({ length: ROWS }, () => Array(COLS).fill(null));
    }

    start() {
        this.grid = this.getEmptyGrid();
        this.score = 0;
        this.lines = 0;
        this.level = 1;
        this.gameOver = false;
        this.paused = false;
        this.holdPiece = null;
        this.canHold = true;
        
        this.spawnPiece();
        this.updateStats();
        
        this.lastDropTime = performance.now();
        if (this.animationId) {
            cancelAnimationFrame(this.animationId);
        }
        this.loop();
    }

    pause() {
        this.paused = true;
    }

    resume() {
        this.paused = false;
        this.lastDropTime = performance.now();
        this.loop();
    }

    spawnPiece() {
        this.currentPiece = this.nextPiece;
        this.nextPiece = new Piece(getRandomPieceType());
        this.drawNextPiece();
        
        this.isLocking = false;
        this.lockResets = 0;

        if (this.checkCollision(this.currentPiece.x, this.currentPiece.y, this.currentPiece.matrix)) {
            this.gameOver = true;
            if (this.onGameOver) this.onGameOver();
        }
    }

    hold() {
        if (!this.canHold) return;
        
        if (this.holdPiece === null) {
            this.holdPiece = new Piece(this.currentPiece.type);
            this.spawnPiece();
        } else {
            const temp = this.currentPiece.type;
            this.currentPiece = new Piece(this.holdPiece.type);
            this.holdPiece = new Piece(temp);
            
            this.isLocking = false;
            this.lockResets = 0;

            if (this.checkCollision(this.currentPiece.x, this.currentPiece.y, this.currentPiece.matrix)) {
                this.gameOver = true;
                if (this.onGameOver) this.onGameOver();
            }
        }
        
        this.canHold = false;
        this.drawHoldPiece();
    }

    checkCollision(x, y, matrix) {
        for (let r = 0; r < matrix.length; r++) {
            for (let c = 0; c < matrix[r].length; c++) {
                if (matrix[r][c] !== 0) {
                    const newX = x + c;
                    const newY = y + r;
                    
                    if (newX < 0 || newX >= COLS || newY >= ROWS) {
                        return true;
                    }
                    if (newY >= 0 && this.grid[newY][newX] !== null) {
                        return true;
                    }
                }
            }
        }
        return false;
    }

    checkLockState() {
        if (this.checkCollision(this.currentPiece.x, this.currentPiece.y + 1, this.currentPiece.matrix)) {
            if (!this.isLocking) {
                this.isLocking = true;
                this.lockStartTime = performance.now();
            }
        } else {
            this.isLocking = false;
        }
    }

    resetLockDelay() {
        if (this.isLocking && this.lockResets < this.maxLockResets) {
            this.lockStartTime = performance.now();
            this.lockResets++;
        }
    }

    moveDownAuto(time) {
        if (!this.currentPiece) return;
        if (!this.checkCollision(this.currentPiece.x, this.currentPiece.y + 1, this.currentPiece.matrix)) {
            this.currentPiece.y++;
            this.lastDropTime = time;
        }
        this.checkLockState();
    }

    moveDown() {
        if (!this.currentPiece) return;
        if (!this.checkCollision(this.currentPiece.x, this.currentPiece.y + 1, this.currentPiece.matrix)) {
            this.currentPiece.y++;
            this.score += 1; // Soft drop score
            this.updateStats();
        } else {
            // If user explicitly pushes down and it's locking, lock immediately (hard lock is space, but holding down can lock faster)
            if (this.isLocking && performance.now() - this.lockStartTime > 50) {
                this.lockPiece();
            }
        }
        this.checkLockState();
    }

    moveLeft() {
        if (!this.currentPiece) return;
        if (!this.checkCollision(this.currentPiece.x - 1, this.currentPiece.y, this.currentPiece.matrix)) {
            this.currentPiece.x--;
            this.resetLockDelay();
        }
        this.checkLockState();
    }

    moveRight() {
        if (!this.currentPiece) return;
        if (!this.checkCollision(this.currentPiece.x + 1, this.currentPiece.y, this.currentPiece.matrix)) {
            this.currentPiece.x++;
            this.resetLockDelay();
        }
        this.checkLockState();
    }

    getDropDepth(matrix, x, y) {
        if (this.checkCollision(x, y, matrix)) return -1;
        let gy = y;
        while (!this.checkCollision(x, gy + 1, matrix)) {
            gy++;
        }
        let maxRow = 0;
        for (let r = 0; r < matrix.length; r++) {
            for (let c = 0; c < matrix[r].length; c++) {
                if (matrix[r][c] !== 0 && r > maxRow) {
                    maxRow = r;
                }
            }
        }
        return gy + maxRow; 
    }

    countHoles(grid) {
        let holes = 0;
        for (let c = 0; c < COLS; c++) {
            let blockFound = false;
            for (let r = 0; r < ROWS; r++) {
                if (grid[r][c] !== null) {
                    blockFound = true;
                } else if (blockFound) {
                    holes++;
                }
            }
        }
        return holes;
    }

    getBumpiness(grid) {
        let heights = Array(COLS).fill(0);
        for (let c = 0; c < COLS; c++) {
            for (let r = 0; r < ROWS; r++) {
                if (grid[r][c] !== null) {
                    heights[c] = ROWS - r;
                    break;
                }
            }
        }
        let bumpiness = 0;
        for (let c = 0; c < COLS - 1; c++) {
            bumpiness += Math.abs(heights[c] - heights[c + 1]);
        }
        return bumpiness;
    }

    evaluatePlacement(matrix, x) {
        let y = this.currentPiece.y;
        
        if (this.checkCollision(x, y, matrix)) {
            return -Infinity;
        }
        
        let gy = y;
        while (!this.checkCollision(x, gy + 1, matrix)) {
            gy++;
        }
        
        if (this.checkCollision(x, gy, matrix)) return -Infinity;
        
        let maxRow = 0;
        for (let r = 0; r < matrix.length; r++) {
            for (let c = 0; c < matrix[r].length; c++) {
                if (matrix[r][c] !== 0 && r > maxRow) {
                    maxRow = r;
                }
            }
        }
        let landingHeight = gy + maxRow;
        
        let simGrid = this.grid.map(row => [...row]);
        for (let r = 0; r < matrix.length; r++) {
            for (let c = 0; c < matrix[r].length; c++) {
                if (matrix[r][c] !== 0) {
                    const gridY = gy + r;
                    const gridX = x + c;
                    if (gridY >= 0 && gridY < ROWS && gridX >= 0 && gridX < COLS) {
                        simGrid[gridY][gridX] = { color: 'temp' };
                    }
                }
            }
        }
        
        let originalHoles = this.countHoles(this.grid);
        let newHoles = this.countHoles(simGrid) - originalHoles;
        
        let contacts = 0;
        for (let r = 0; r < matrix.length; r++) {
            for (let c = 0; c < matrix[r].length; c++) {
                if (matrix[r][c] !== 0) {
                    const px = x + c;
                    const py = gy + r;
                    
                    if (py + 1 >= ROWS) {
                        contacts += 2;
                    } else if (this.grid[py + 1][px] !== null) {
                        contacts += 2;
                    }
                    
                    if (px - 1 < 0) {
                        contacts += 1;
                    } else if (this.grid[py][px - 1] !== null) {
                        contacts += 1;
                    }
                    
                    if (px + 1 >= COLS) {
                        contacts += 1;
                    } else if (this.grid[py][px + 1] !== null) {
                        contacts += 1;
                    }
                }
            }
        }
        
        let bumpiness = this.getBumpiness(simGrid);
        
        let score = (landingHeight * 4.0) - (newHoles * 35.0) - (bumpiness * 1.5) + (contacts * 2.0);
        return score;
    }

    setTargetX(mouseCol) {
        if (!this.currentPiece) return;
        
        let bestScore = -Infinity;
        let bestRotIndex = -1;
        let bestX = this.currentPiece.x;
        
        const originalIndex = this.currentPiece.rotationIndex;
        const originalX = this.currentPiece.x;
        const startX = this.currentPiece.x;
        const startIndex = this.currentPiece.rotationIndex;
        
        for (let rotIdx = 0; rotIdx < 4; rotIdx++) {
            const matrix = this.currentPiece.rotations[rotIdx];
            
            let minC = 99, maxC = -99;
            for (let r = 0; r < matrix.length; r++) {
                for (let c = 0; c < matrix[r].length; c++) {
                    if (matrix[r][c] !== 0) {
                        if (c < minC) minC = c;
                        if (c > maxC) maxC = c;
                    }
                }
            }
            if (minC > maxC) continue;
            
            let pieceWidth = maxC - minC + 1;
            let pieceCenterOffset = minC + (pieceWidth - 1) / 2;
            let x = Math.round(mouseCol - pieceCenterOffset);
            
            if (x + minC < 0) x = -minC;
            if (x + maxC >= COLS) x = COLS - 1 - maxC;
            
            let score = this.evaluatePlacement(matrix, x);
            
            if (rotIdx === originalIndex) {
                score += 0.5;
                if (x === originalX) {
                    score += 0.2;
                }
            }
            
            if (score > bestScore) {
                bestScore = score;
                bestRotIndex = rotIdx;
                bestX = x;
            }
        }
        
        if (bestRotIndex !== -1 && bestScore !== -Infinity) {
            let step = bestX > this.currentPiece.x ? 1 : -1;
            let currentX = this.currentPiece.x;
            let pathClear = true;
            
            while (currentX !== bestX) {
                currentX += step;
                if (this.checkCollision(currentX, this.currentPiece.y, this.currentPiece.rotations[bestRotIndex])) {
                    pathClear = false;
                    break;
                }
            }
            
            if (pathClear) {
                this.currentPiece.rotationIndex = bestRotIndex;
                this.currentPiece.matrix = this.currentPiece.rotations[bestRotIndex];
                this.currentPiece.x = bestX;
            } else {
                let step2 = bestX > this.currentPiece.x ? 1 : -1;
                let lastValidX = this.currentPiece.x;
                let currentX2 = this.currentPiece.x;
                
                const oldMatrix = this.currentPiece.matrix;
                const oldIndex = this.currentPiece.rotationIndex;
                this.currentPiece.rotationIndex = bestRotIndex;
                this.currentPiece.matrix = this.currentPiece.rotations[bestRotIndex];
                
                while (currentX2 !== bestX) {
                    currentX2 += step2;
                    if (!this.checkCollision(currentX2, this.currentPiece.y, this.currentPiece.matrix)) {
                        lastValidX = currentX2;
                    } else {
                        break;
                    }
                }
                
                if (lastValidX !== this.currentPiece.x) {
                    this.currentPiece.x = lastValidX;
                } else {
                    this.currentPiece.matrix = oldMatrix;
                    this.currentPiece.rotationIndex = oldIndex;
                }
            }
        }
        
        if (this.currentPiece.x !== startX || this.currentPiece.rotationIndex !== startIndex) {
            this.resetLockDelay();
        }

        this.checkLockState();
    }

    rotate() {
        if (!this.currentPiece) return;
        if (this.currentPiece.type === 'O') {
            this.resetLockDelay();
            return;
        }
        
        const oldState = this.currentPiece.rotationIndex;
        
        this.currentPiece.rotateRight();
        const newState = this.currentPiece.rotationIndex;
        const stateTrans = `${oldState}->${newState}`;
        
        const table = this.currentPiece.type === 'I' ? KICK_DATA.I : KICK_DATA.NORMAL;
        const kicks = table[stateTrans];
        
        let kickSuccess = false;
        
        for (let i = 0; i < kicks.length; i++) {
            const [dx, dy] = kicks[i];
            if (!this.checkCollision(this.currentPiece.x + dx, this.currentPiece.y + dy, this.currentPiece.matrix)) {
                this.currentPiece.x += dx;
                this.currentPiece.y += dy;
                kickSuccess = true;
                break;
            }
        }
        
        if (kickSuccess) {
            this.resetLockDelay();
        } else {
            // Revert
            this.currentPiece.rotateLeft(); // internal index reverse
        }
        this.checkLockState();
    }

    rotateCounterClockwise() {
        if (!this.currentPiece) return;
        if (this.currentPiece.type === 'O') {
            this.resetLockDelay();
            return;
        }
        
        const oldState = this.currentPiece.rotationIndex;
        
        this.currentPiece.rotateLeft();
        const newState = this.currentPiece.rotationIndex;
        const stateTrans = `${oldState}->${newState}`;
        
        const table = this.currentPiece.type === 'I' ? KICK_DATA.I : KICK_DATA.NORMAL;
        const kicks = table[stateTrans];
        
        let kickSuccess = false;
        
        for (let i = 0; i < kicks.length; i++) {
            const [dx, dy] = kicks[i];
            if (!this.checkCollision(this.currentPiece.x + dx, this.currentPiece.y + dy, this.currentPiece.matrix)) {
                this.currentPiece.x += dx;
                this.currentPiece.y += dy;
                kickSuccess = true;
                break;
            }
        }
        
        if (kickSuccess) {
            this.resetLockDelay();
        } else {
            // Revert
            this.currentPiece.rotateRight(); // internal index reverse
        }
        this.checkLockState();
    }

    hardDrop() {
        if (!this.currentPiece) return;
        let dropDistance = 0;
        while (!this.checkCollision(this.currentPiece.x, this.currentPiece.y + 1, this.currentPiece.matrix)) {
            this.currentPiece.y++;
            dropDistance++;
        }
        this.score += dropDistance * 2; // Hard drop score
        this.updateStats();
        this.lockPiece();
    }

    lockPiece() {
        for (let r = 0; r < this.currentPiece.matrix.length; r++) {
            for (let c = 0; c < this.currentPiece.matrix[r].length; c++) {
                if (this.currentPiece.matrix[r][c] !== 0) {
                    const gridY = this.currentPiece.y + r;
                    const gridX = this.currentPiece.x + c;
                    
                    if (gridY < 0) {
                        this.gameOver = true;
                        if (this.onGameOver) this.onGameOver();
                        return;
                    }
                    
                    this.grid[gridY][gridX] = {
                        color: this.currentPiece.color,
                        glow: this.currentPiece.glow
                    };
                }
            }
        }
        
        musicPlayer.playDropSound();
        this.clearLines();
        this.spawnPiece();
        this.canHold = true;
        
        if (this.onGridChange) this.onGridChange(this.grid);
    }

    clearLines() {
        let linesCleared = 0;
        
        for (let r = ROWS - 1; r >= 0; r--) {
            let isFull = true;
            for (let c = 0; c < COLS; c++) {
                if (this.grid[r][c] === null) {
                    isFull = false;
                    break;
                }
            }
            
            if (isFull) {
                this.grid.splice(r, 1);
                this.grid.unshift(Array(COLS).fill(null));
                linesCleared++;
                r++; 
            }
        }
        
        if (linesCleared > 0) {
            this.lines += linesCleared;
            if (this.onLinesCleared) this.onLinesCleared(linesCleared);
            
            musicPlayer.playLineClearSound(linesCleared);
            
            const lineScores = [0, 100, 300, 500, 800];
            const baseScore = lineScores[linesCleared];
            const addedScore = baseScore * this.level;
            this.score += addedScore;
            
            this.showFloatingText(`+${addedScore}`, '#00d2ff');
            
            this.level = Math.floor(this.lines / 10) + 1;
            this.dropInterval = Math.max(100, 1000 - (this.level - 1) * 100);
            
            this.updateStats();
        }
    }
    
    addGarbageLines(numLines) {
        this.grid.splice(0, numLines);
        for (let i = 0; i < numLines; i++) {
            const row = Array(COLS).fill({ color: '#555555', glow: 'rgba(85,85,85,0.5)' });
            const holeIndex = Math.floor(Math.random() * COLS);
            row[holeIndex] = null;
            this.grid.push(row);
        }
        if (this.currentPiece) {
            this.currentPiece.y -= numLines;
        }
        if (this.onGridChange) this.onGridChange(this.grid);
    }
    
    showFloatingText(text, color) {
        const container = document.getElementById('floating-text-container');
        if (!container) return;
        
        const el = document.createElement('div');
        el.className = 'floating-text';
        el.innerText = text;
        el.style.color = color;
        el.style.left = `calc(50% + ${Math.random() * 40 - 20}px)`;
        el.style.top = `calc(50% + ${Math.random() * 40 - 20}px)`;
        
        container.appendChild(el);
        
        setTimeout(() => { el.remove(); }, 1000);
    }

    updateStats() {
        if (this.scoreElement) this.scoreElement.innerText = this.score.toLocaleString();
        if (this.levelElement) this.levelElement.innerText = this.level;
        if (this.linesElement) this.linesElement.innerText = this.lines;
    }

    drawBlock(ctx, x, y, color, glow, size = BLOCK_SIZE) {
        ctx.fillStyle = color;
        ctx.shadowBlur = 15;
        ctx.shadowColor = glow;
        
        ctx.fillRect(x * size + 1, y * size + 1, size - 2, size - 2);
        
        ctx.shadowBlur = 0;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
        ctx.fillRect(x * size + 1, y * size + 1, size - 2, size / 4);
        
        ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
        ctx.fillRect(x * size + 1, y * size + size - (size / 4) - 1, size - 2, size / 4);
    }

    draw() {
        this.ctx.clearRect(0, 0, this.ctx.canvas.width, this.ctx.canvas.height);
        
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                if (this.grid[r][c] !== null) {
                    this.drawBlock(this.ctx, c, r, this.grid[r][c].color, this.grid[r][c].glow);
                }
            }
        }
        
        if (this.currentPiece) {
            let ghostY = this.currentPiece.y;
            while (!this.checkCollision(this.currentPiece.x, ghostY + 1, this.currentPiece.matrix)) {
                ghostY++;
            }
            
            this.ctx.globalAlpha = 0.2;
            for (let r = 0; r < this.currentPiece.matrix.length; r++) {
                for (let c = 0; c < this.currentPiece.matrix[r].length; c++) {
                    if (this.currentPiece.matrix[r][c] !== 0) {
                        if (ghostY + r >= 0) {
                            this.drawBlock(this.ctx, this.currentPiece.x + c, ghostY + r, this.currentPiece.color, this.currentPiece.glow);
                        }
                    }
                }
            }
            this.ctx.globalAlpha = 1.0;
        }

        if (this.currentPiece) {
            for (let r = 0; r < this.currentPiece.matrix.length; r++) {
                for (let c = 0; c < this.currentPiece.matrix[r].length; c++) {
                    if (this.currentPiece.matrix[r][c] !== 0) {
                        if (this.currentPiece.y + r >= 0) {
                            this.drawBlock(this.ctx, this.currentPiece.x + c, this.currentPiece.y + r, this.currentPiece.color, this.currentPiece.glow);
                        }
                    }
                }
            }
        }
    }

    drawPreview(ctx, piece, width, height) {
        ctx.clearRect(0, 0, width, height);
        if (!piece) return;
        
        const previewSize = 20;
        const rows = piece.matrix.length;
        const cols = piece.matrix[0].length;
        
        const offsetX = (width / previewSize - cols) / 2;
        const offsetY = (height / previewSize - rows) / 2;
        
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                if (piece.matrix[r][c] !== 0) {
                    this.drawBlock(ctx, offsetX + c, offsetY + r, piece.color, piece.glow, previewSize);
                }
            }
        }
    }

    drawNextPiece() {
        this.drawPreview(this.nextCtx, this.nextPiece, this.nextCtx.canvas.width, this.nextCtx.canvas.height);
    }
    
    drawHoldPiece() {
        this.drawPreview(this.holdCtx, this.holdPiece, this.holdCtx.canvas.width, this.holdCtx.canvas.height);
    }

    loop = (time = 0) => {
        if (this.gameOver || this.paused) return;

        const deltaTime = time - this.lastDropTime;

        if (deltaTime > this.dropInterval) {
            this.moveDownAuto(time);
        }

        if (this.isLocking && performance.now() - this.lockStartTime > 500) {
            this.lockPiece();
        }

        this.draw();
        this.animationId = requestAnimationFrame(this.loop);
    }
}
