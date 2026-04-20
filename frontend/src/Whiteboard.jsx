import React, { useRef, useEffect, useState } from 'react';
import { X, Trash2, Pencil } from 'lucide-react';

export default function Whiteboard({ socket, onClose }) {
    const canvasRef = useRef(null);
    const containerRef = useRef(null);
    const [color, setColor] = useState('#000000');
    const [brushSize, setBrushSize] = useState(3);
    
    // Core drawing states
    const isDrawing = useRef(false);
    const current = useRef({ x: 0, y: 0 });
    const lastEmitTime = useRef(Date.now());

    // Initialize Canvas and Handle High-DPI
    useEffect(() => {
        const canvas = canvasRef.current;
        const container = containerRef.current;
        if (!canvas || !container) return;

        const ctx = canvas.getContext('2d');

        // Resize Observer strictly mapping real bounds to logical bounds
        const resizeObserver = new ResizeObserver((entries) => {
            for (let entry of entries) {
                const { width, height } = entry.contentRect;
                
                // Device pixel ratio optimization for retina screens
                const dpr = window.devicePixelRatio || 1;
                
                // Setup physical dimensions
                canvas.width = width * dpr;
                canvas.height = height * dpr;
                
                // Keep CSS bounds tight
                canvas.style.width = `${width}px`;
                canvas.style.height = `${height}px`;
                
                // Normalize DPI scaling across the context
                ctx.setTransform(1, 0, 0, 1, 0, 0);
                ctx.scale(dpr, dpr);
                
                // We keep line settings intact through resizes
                ctx.lineCap = 'round';
                ctx.lineJoin = 'round';
            }
        });

        resizeObserver.observe(container);

        // Socket listeners
        const onDrawEvent = (data) => {
            drawLine(data.x0, data.y0, data.x1, data.y1, data.color, data.size, false);
        };
        const onClearEvent = () => {
             const dpr = window.devicePixelRatio || 1;
             ctx.clearRect(0, 0, canvas.width / dpr, canvas.height / dpr);
        };

        socket.current.on('draw', onDrawEvent);
        socket.current.on('clearBoard', onClearEvent);

        return () => {
            resizeObserver.disconnect();
            socket.current.off('draw', onDrawEvent);
            socket.current.off('clearBoard', onClearEvent);
        };
    }, [socket]);

    const drawLine = (x0, y0, x1, y1, colorStr, size, emit) => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');

        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.strokeStyle = colorStr;
        ctx.lineWidth = size;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke();
        ctx.closePath();

        if (!emit) return;
        
        // Broadcast the event
        socket.current.emit('draw', { x0, y0, x1, y1, color: colorStr, size });
    };

    const getMousePos = (e) => {
        const canvas = canvasRef.current;
        const rect = canvas.getBoundingClientRect();
        const clientX = e.touches ? e.touches[0].clientX : e.clientX;
        const clientY = e.touches ? e.touches[0].clientY : e.clientY;
        return {
            x: clientX - rect.left,
            y: clientY - rect.top
        };
    };

    const onMouseDown = (e) => {
        isDrawing.current = true;
        const pos = getMousePos(e);
        current.current = { x: pos.x, y: pos.y };
    };

    const onMouseMove = (e) => {
        if (!isDrawing.current) return;
        const pos = getMousePos(e);
        
        drawLine(current.current.x, current.current.y, pos.x, pos.y, color, brushSize, true);
        current.current = { x: pos.x, y: pos.y };

        // 20ms Throttle artificial lockout
        const now = Date.now();
        if (now - lastEmitTime.current > 20) {
           lastEmitTime.current = now;
        }
    };

    const onMouseUp = (e) => {
        if (!isDrawing.current) return;
        isDrawing.current = false;
        const pos = getMousePos(e);
        drawLine(current.current.x, current.current.y, pos.x, pos.y, color, brushSize, true);
    };

    const clearBoardLocally = () => {
        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        const dpr = window.devicePixelRatio || 1;
        ctx.clearRect(0, 0, canvas.width / dpr, canvas.height / dpr);
        socket.current.emit('clearBoard');
    };

    return (
        <div className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-sm overflow-auto p-2 sm:p-4 animate-in fade-in duration-200">
            <div className="flex flex-col h-[calc(100vh-2rem)] min-w-[800px] min-h-[500px]">
                {/* Toolbar */}
                <div className="bg-white rounded-xl sm:rounded-2xl shadow-xl p-2 sm:p-3 mb-2 sm:mb-4 flex flex-wrap items-center justify-center sm:justify-between gap-2 sm:gap-4 z-10 shrink-0 mx-auto w-full max-w-4xl">
                
                <div className="flex items-center justify-center flex-wrap gap-2 sm:gap-6">
                    <div className="flex items-center gap-1 sm:gap-2">
                        <Pencil className="w-4 h-4 sm:w-5 sm:h-5 text-gray-500" />
                        <span className="font-semibold text-gray-700 hidden sm:inline">Whiteboard</span>
                    </div>

                    <div className="hidden sm:block h-6 w-px bg-gray-200"></div>

                    {/* Colors */}
                    <div className="flex items-center gap-1 sm:gap-2">
                        {['#000000', '#ef4444', '#3b82f6', '#22c55e', '#eab308'].map(c => (
                            <button
                                key={c}
                                onClick={() => setColor(c)}
                                className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full border-2 transition-transform ${color === c ? 'scale-110 border-gray-400' : 'border-transparent hover:scale-105'}`}
                                style={{ backgroundColor: c }}
                                title="Color picker"
                            />
                        ))}
                    </div>

                    {/* Brush Size */}
                    <div className="flex items-center gap-3 hidden sm:flex">
                        <span className="text-xs text-gray-500 font-medium">Size</span>
                        <input 
                            type="range" 
                            min="1" 
                            max="20" 
                            value={brushSize} 
                            onChange={(e) => setBrushSize(Number(e.target.value))}
                            className="w-24 accent-green-500"
                        />
                    </div>
                </div>

                <div className="flex items-center justify-center w-full sm:w-auto gap-2 sm:gap-3 mt-1 sm:mt-0">
                    <button 
                        onClick={clearBoardLocally}
                        className="flex-1 sm:flex-none flex justify-center items-center gap-1 sm:gap-2 bg-red-50 text-red-600 px-3 py-1.5 sm:px-4 sm:py-2 rounded-lg hover:bg-red-100 transition-colors font-medium text-xs sm:text-sm"
                    >
                        <Trash2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> <span>Clear</span>
                    </button>

                    <button 
                        onClick={onClose}
                        className="flex-1 sm:flex-none flex justify-center items-center gap-1 sm:gap-2 bg-gray-100 text-gray-700 px-3 py-1.5 sm:px-4 sm:py-2 rounded-lg hover:bg-gray-200 transition-colors font-medium text-xs sm:text-sm"
                    >
                        <X className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> <span>Close</span>
                    </button>
                </div>
            </div>

            {/* Drawing Canvas */}
            <div 
                ref={containerRef} 
                className="flex-1 w-full max-w-6xl mx-auto bg-white rounded-2xl shadow-2xl overflow-hidden touch-none relative cursor-crosshair"
            >
                <canvas 
                    ref={canvasRef}
                    onMouseDown={onMouseDown}
                    onMouseMove={onMouseMove}
                    onMouseUp={onMouseUp}
                    onMouseOut={onMouseUp}
                    onTouchStart={onMouseDown}
                    onTouchMove={onMouseMove}
                    onTouchEnd={onMouseUp}
                    onTouchCancel={onMouseUp}
                    className="absolute inset-0 w-full h-full"
                />
            </div>
            </div>
        </div>
    );
}
