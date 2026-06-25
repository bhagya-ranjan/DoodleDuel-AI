import { useEffect, useRef, useCallback } from 'react';

// Drawing coordinates are sent as fractions (0..1) of canvas width/height
// rather than raw pixels. This is the detail that makes sync actually
// work across clients with different screen sizes -- a phone and a
// laptop will have different canvas pixel dimensions, so sending raw
// pixel coordinates would draw in the wrong place on a differently
// sized screen. Normalizing to fractions fixes that.

const ERASER_COLOR = '#f4f1ea';

export default function Canvas({
  isDrawer,
  socket,
  clearSignal,
  brushColor,
  brushSize,
  tool,
}) {
  const canvasRef = useRef(null);
  const ctxRef = useRef(null);
  const drawingRef = useRef(false);
  const lastPointRef = useRef(null);

  const resizeCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const parent = canvas.parentElement;
    const ratio = window.devicePixelRatio || 1;
    const { width, height } = parent.getBoundingClientRect();

    // Preserve existing drawing across a resize by snapshotting first.
    const prev = document.createElement('canvas');
    prev.width = canvas.width;
    prev.height = canvas.height;
    if (canvas.width > 0 && canvas.height > 0) {
      prev.getContext('2d').drawImage(canvas, 0, 0);
    }

    canvas.width = width * ratio;
    canvas.height = height * ratio;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    const ctx = canvas.getContext('2d');
    ctx.scale(ratio, ratio);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.fillStyle = '#f4f1ea';
    ctx.fillRect(0, 0, width, height);
    if (prev.width > 0) {
      ctx.drawImage(prev, 0, 0, prev.width, prev.height, 0, 0, width, height);
    }
    ctxRef.current = ctx;
  }, []);

  useEffect(() => {
    resizeCanvas();
    const handleResize = () => resizeCanvas();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const clearCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = ctxRef.current;
    if (!canvas || !ctx) return;
    const ratio = window.devicePixelRatio || 1;
    ctx.fillStyle = '#f4f1ea';
    ctx.fillRect(0, 0, canvas.width / ratio, canvas.height / ratio);
  }, []);

  // Re-clear when the server broadcasts a clear, or a fresh round starts.
  useEffect(() => {
    clearCanvas();
  }, [clearSignal, clearCanvas]);

  const drawSegment = useCallback((from, to, color, size) => {
    const ctx = ctxRef.current;
    const canvas = canvasRef.current;
    if (!ctx || !canvas) return;
    const ratio = window.devicePixelRatio || 1;
    const w = canvas.width / ratio;
    const h = canvas.height / ratio;

    ctx.strokeStyle = color;
    ctx.lineWidth = size;
    ctx.beginPath();
    ctx.moveTo(from.x * w, from.y * h);
    ctx.lineTo(to.x * w, to.y * h);
    ctx.stroke();
  }, []);

  useEffect(() => {
    const s = socket?.current;
    if (!s) return;
    const handleRemoteStroke = (stroke) => {
      drawSegment(stroke.from, stroke.to, stroke.color, stroke.size);
    };
    s.on('stroke:draw', handleRemoteStroke);
    return () => s.off('stroke:draw', handleRemoteStroke);
  }, [socket, drawSegment]);

  // Responds to the server asking for a canvas snapshot -- used only by
  // the AI player feature, to give it something to look at without the
  // server ever needing its own canvas-rendering capability. Any
  // connected non-drawer can be asked; this just answers if asked.
  useEffect(() => {
    
    const s = socket?.current;
    if (!s) return;
    const handleSnapshotRequest = ({ requestId }) => {
      console.log("[CLIENT] Snapshot requested");
      const canvas = canvasRef.current;
      
      let dataUrl;
      try {
        dataUrl = canvas ? canvas.toDataURL('image/png') : null;
        console.log("[CLIENT] Snapshot size:", dataUrl?.length);
      } catch (e){
        // toDataURL can throw if the canvas is tainted or unavailable --
        // respond with null rather than let this throw into the socket
        // event loop, so the AI loop on the server just skips this tick.
        console.error(e);
        dataUrl = null;
      }
      console.log("[CLIENT] Sending snapshot");
      s.emit('canvas:snapshot', { requestId, dataUrl });
    };
    s.on('canvas:requestSnapshot', handleSnapshotRequest);
    return () => s.off('canvas:requestSnapshot', handleSnapshotRequest);
  }, [socket]);

  const getRelativePoint = useCallback((e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return {
      x: (clientX - rect.left) / rect.width,
      y: (clientY - rect.top) / rect.height,
    };
  }, []);

  const handlePointerDown = useCallback(
    (e) => {
      if (!isDrawer) return;
      e.preventDefault();
      drawingRef.current = true;
      lastPointRef.current = getRelativePoint(e);
    },
    [isDrawer, getRelativePoint],
  );

  const handlePointerMove = useCallback(
    (e) => {
      if (!isDrawer || !drawingRef.current) return;
      e.preventDefault();
      const point = getRelativePoint(e);
      const from = lastPointRef.current;
      const color = tool === 'eraser' ? ERASER_COLOR : brushColor;
      const size = tool === 'eraser' ? brushSize * 3 : brushSize;

      drawSegment(from, point, color, size);

      const stroke = { from, to: point, color, size };
      socket?.current?.emit('stroke:draw', stroke);

      lastPointRef.current = point;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- socket is a ref; refs are intentionally excluded from deps since .current is read fresh on every call
    [isDrawer, brushColor, brushSize, tool, drawSegment, getRelativePoint],
  );

  const handlePointerUp = useCallback(() => {
    drawingRef.current = false;
    lastPointRef.current = null;
  }, []);

return (
  <div className="relative h-full w-full overflow-hidden rounded-3xl border-2 border-zinc-800 bg-[#f8f6ef] shadow-2xl">

    <canvas
      ref={canvasRef}
      className={`h-full w-full cursor-crosshair touch-none ${
        isDrawer
          ? "cursor-crosshair"
          : "cursor-not-allowed opacity-95"
      }`}
      onMouseDown={handlePointerDown}
      onMouseMove={handlePointerMove}
      onMouseUp={handlePointerUp}
      onMouseLeave={handlePointerUp}
      onTouchStart={handlePointerDown}
      onTouchMove={handlePointerMove}
      onTouchEnd={handlePointerUp}
      aria-label={
        isDrawer
          ? "Drawing canvas"
          : "View only canvas"
      }
      role="img"
    />

    {/* Top Badge */}

    <div className="absolute left-5 top-5 rounded-xl bg-black/70 px-4 py-2 text-sm font-semibold text-white backdrop-blur">

      {isDrawer ? "🎨 You are Drawing" : "👀 Guess the Word"}

    </div>

  </div>
);
}
