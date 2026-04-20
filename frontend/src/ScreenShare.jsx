import React, { useEffect, useRef, useState } from 'react';
import { Maximize, Minimize, X, MonitorOff } from 'lucide-react';

const iceServers = {
    iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' }
    ]
};

export default function ScreenShare({ socket, userName, activeSharer, setActiveSharer }) {
    const [isMaximized, setIsMaximized] = useState(false);
    const videoRef = useRef(null);
    const localStreamRef = useRef(null);
    const peerConnectionsRef = useRef({}); // For Host: { watcherName: RTCPeerConnection }
    const watcherPcRef = useRef(null); // For Watcher: RTCPeerConnection

    const isHost = activeSharer === userName;

    // HOST LOGIC (Sharing screen)
    useEffect(() => {
        if (!isHost) return;

        let active = true;
        const startCapture = async () => {
            try {
                const stream = await navigator.mediaDevices.getDisplayMedia({
                    video: { cursor: "always" },
                    audio: true
                });
                if (!active) return;
                
                localStreamRef.current = stream;
                if (videoRef.current) {
                    videoRef.current.srcObject = stream;
                }

                // If user natively stops sharing via browser bar
                stream.getVideoTracks()[0].onended = () => {
                    handleStop();
                };

                // Announce to the room we are sharing
                socket.current.emit('startScreenShare', userName);

            } catch (err) {
                console.error("Screen Share Error:", err);
                alert(`Screen sharing failed: ${err.message || 'This browser/device does not natively support screen capture.'}`);
                setActiveSharer(null);
            }
        };

        startCapture();

        const handleJoin = async (watcherName) => {
            // Setup a new WebRTC peer for this watcher (Mesh architecture)
            const pc = new RTCPeerConnection(iceServers);
            peerConnectionsRef.current[watcherName] = pc;

            if (localStreamRef.current) {
                localStreamRef.current.getTracks().forEach((track) => {
                    pc.addTrack(track, localStreamRef.current);
                });
            }

            pc.onicecandidate = (e) => {
                if (e.candidate) {
                    socket.current.emit('screenShareIceCandidate', {
                        target: watcherName,
                        candidate: e.candidate,
                        sender: userName
                    });
                }
            };

            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            
            socket.current.emit('screenShareOffer', {
                target: watcherName,
                offer,
                sender: userName
            });
        };

        const handleAnswer = async (data) => {
            if (data.target === userName) {
                const pc = peerConnectionsRef.current[data.sender];
                if (pc) await pc.setRemoteDescription(new RTCSessionDescription(data.answer));
            }
        };

        const handleCandidate = async (data) => {
            if (data.target === userName) {
                const pc = peerConnectionsRef.current[data.sender];
                if (pc && data.candidate) {
                    await pc.addIceCandidate(new RTCIceCandidate(data.candidate));
                }
            }
        };

        socket.current.on('joinScreenShare', handleJoin);
        socket.current.on('screenShareAnswer', handleAnswer);
        socket.current.on('screenShareIceCandidate', handleCandidate);

        return () => {
            active = false;
            if (localStreamRef.current) {
                localStreamRef.current.getTracks().forEach(t => t.stop());
            }
            Object.values(peerConnectionsRef.current).forEach(pc => pc.close());
            peerConnectionsRef.current = {};
            socket.current.off('joinScreenShare', handleJoin);
            socket.current.off('screenShareAnswer', handleAnswer);
            socket.current.off('screenShareIceCandidate', handleCandidate);
        };
    }, [isHost, socket, userName, setActiveSharer]);

    // WATCHER LOGIC (Viewing screen)
    useEffect(() => {
        if (isHost || !activeSharer) return;

        // Tell host we want connection
        socket.current.emit('joinScreenShare', userName);

        const handleOffer = async (data) => {
            // data.sender === activeSharer
            if (data.target === userName && data.sender === activeSharer) {
                const pc = new RTCPeerConnection(iceServers);
                watcherPcRef.current = pc;

                pc.ontrack = (event) => {
                    if (videoRef.current) {
                        videoRef.current.srcObject = event.streams[0];
                    }
                };

                pc.onicecandidate = (e) => {
                    if (e.candidate) {
                        socket.current.emit('screenShareIceCandidate', {
                            target: activeSharer,
                            candidate: e.candidate,
                            sender: userName
                        });
                    }
                };

                await pc.setRemoteDescription(new RTCSessionDescription(data.offer));
                const answer = await pc.createAnswer();
                await pc.setLocalDescription(answer);

                socket.current.emit('screenShareAnswer', {
                    target: activeSharer,
                    answer,
                    sender: userName
                });
            }
        };

        const handleCandidate = async (data) => {
            if (data.target === userName && data.sender === activeSharer && watcherPcRef.current) {
                await watcherPcRef.current.addIceCandidate(new RTCIceCandidate(data.candidate));
            }
        };

        const handleStop = (sharerId) => {
            if (sharerId === activeSharer) {
                setActiveSharer(null);
            }
        };

        socket.current.on('screenShareOffer', handleOffer);
        socket.current.on('screenShareIceCandidate', handleCandidate);
        socket.current.on('stopScreenShare', handleStop);

        return () => {
            if (watcherPcRef.current) {
                watcherPcRef.current.close();
            }
            socket.current.off('screenShareOffer', handleOffer);
            socket.current.off('screenShareIceCandidate', handleCandidate);
            socket.current.off('stopScreenShare', handleStop);
        };
    }, [isHost, activeSharer, socket, userName, setActiveSharer]);

    const handleStop = () => {
        if (isHost) {
            socket.current.emit('stopScreenShare', userName);
        }
        setActiveSharer(null);
    };

    if (!activeSharer) return null;

    return (
        <div className={`fixed z-50 transition-all duration-300 ${
            isMaximized 
                ? 'inset-4 rounded-xl' 
                : 'top-20 right-4 w-72 h-48 md:w-96 md:h-64 rounded-xl shadow-2xl'
        } bg-black border border-gray-700 flex flex-col overflow-hidden`}>
            
            {/* Header */}
            <div className="bg-gray-900 px-3 py-2 flex items-center justify-between z-10 shrink-0">
                <div className="flex items-center gap-2">
                    <div className="w-2 h-2 bg-red-500 rounded-full animate-pulse"></div>
                    <span className="text-white text-xs font-semibold bg-red-500/20 px-2 py-0.5 rounded text-red-400 uppercase tracking-wider">
                        Live
                    </span>
                    <span className="text-gray-300 text-sm font-medium ml-2 truncate max-w-[150px]">
                        {isHost ? 'Your Screen' : `${activeSharer}'s Screen`}
                    </span>
                </div>
                <div className="flex items-center gap-1">
                    <button onClick={() => setIsMaximized(!isMaximized)} className="p-1.5 text-gray-400 hover:text-white hover:bg-white/10 rounded transition-colors">
                        {isMaximized ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
                    </button>
                    <button onClick={handleStop} className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-white/10 rounded transition-colors" title="Disconnect">
                        {isHost ? <MonitorOff className="w-4 h-4" /> : <X className="w-4 h-4" />}
                    </button>
                </div>
            </div>

            {/* Video Container */}
            <div className="flex-1 bg-black relative">
                <video 
                    ref={videoRef}
                    autoPlay 
                    playsInline 
                    muted={isHost} // Mute self to prevent feedback
                    className="w-full h-full object-contain"
                />
            </div>
        </div>
    );
}
