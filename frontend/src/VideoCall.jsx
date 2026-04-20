import React, { useEffect, useRef, useState } from 'react';
import { Phone, PhoneOff, Video, Mic, MicOff, VideoOff } from 'lucide-react';

export default function VideoCall({ 
    socket, 
    userName, 
    callStatus, 
    setCallStatus, 
    incomingCallData,
    callPartnerData,
    setCallPartnerData
}) {
    const localVideoRef = useRef(null);
    const remoteVideoRef = useRef(null);
    const peerConnectionRef = useRef(null);
    const localStreamRef = useRef(null);
    const remoteStreamRef = useRef(null);
    
    const [micOn, setMicOn] = useState(true);
    const [videoOn, setVideoOn] = useState(true);

    const iceServers = {
        iceServers: [
            { urls: 'stun:stun.l.google.com:19302' },
            { urls: 'stun:stun1.l.google.com:19302' }
        ]
    };

    // Safely assign streams when the DOM finally renders the in_call view
    useEffect(() => {
        if (callStatus === 'in_call') {
            if (localVideoRef.current && localStreamRef.current) {
                localVideoRef.current.srcObject = localStreamRef.current;
            }
            if (remoteVideoRef.current && remoteStreamRef.current) {
                remoteVideoRef.current.srcObject = remoteStreamRef.current;
            }
        }
    }, [callStatus]);

    // Clean up function to stop media tracks and close peer connection
    const endCallAndCleanUp = () => {
        if (localStreamRef.current) {
            localStreamRef.current.getTracks().forEach(track => track.stop());
        }
        if (peerConnectionRef.current) {
            peerConnectionRef.current.close();
            peerConnectionRef.current = null;
        }
        localStreamRef.current = null;
        remoteStreamRef.current = null;
        setCallStatus('idle');
        setCallPartnerData(null);
    };

    // Initialize media and caller
    const startCall = async (isCaller, partnerName) => {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
            localStreamRef.current = stream;
            if (localVideoRef.current) {
                localVideoRef.current.srcObject = stream;
            }

            const pc = new RTCPeerConnection(iceServers);
            peerConnectionRef.current = pc;

            // Add local tracks to peer connection
            stream.getTracks().forEach(track => {
                pc.addTrack(track, stream);
            });

            // Listen for remote tracks
            pc.ontrack = (event) => {
                remoteStreamRef.current = event.streams[0];
                if (remoteVideoRef.current) {
                    remoteVideoRef.current.srcObject = remoteStreamRef.current;
                }
            };

            // Listen for ICE candidates
            pc.onicecandidate = (event) => {
                if (event.candidate) {
                    socket.current.emit('webrtc_ice_candidate', {
                        target: partnerName,
                        sender: userName,
                        candidate: event.candidate
                    });
                }
            };

            if (isCaller) {
                // Create offer
                const offer = await pc.createOffer();
                await pc.setLocalDescription(offer);
                socket.current.emit('webrtc_offer', {
                    target: partnerName,
                    sender: userName,
                    sdp: pc.localDescription
                });
            }
        } catch (err) {
            console.error('Error starting video call:', err);
            endCallAndCleanUp();
            alert("Could not access camera/microphone");
        }
    };

    useEffect(() => {
        if (!socket.current) return;

        const handleOffer = async (data) => {
            if (data.target !== userName) return; // not for us
            if (!peerConnectionRef.current) return; // shouldn't happen if we accepted

            await peerConnectionRef.current.setRemoteDescription(new RTCSessionDescription(data.sdp));
            const answer = await peerConnectionRef.current.createAnswer();
            await peerConnectionRef.current.setLocalDescription(answer);
            
            socket.current.emit('webrtc_answer', {
                target: data.sender,
                sender: userName,
                sdp: peerConnectionRef.current.localDescription
            });
        };

        const handleAnswer = async (data) => {
            if (data.target !== userName) return; // not for us
            if (!peerConnectionRef.current) return; // shouldn't happen
            
            await peerConnectionRef.current.setRemoteDescription(new RTCSessionDescription(data.sdp));
            setCallStatus('in_call');
        };

        const handleIceCandidate = async (data) => {
            if (data.target !== userName) return; // not for us
            if (!peerConnectionRef.current) return;

            try {
                await peerConnectionRef.current.addIceCandidate(new RTCIceCandidate(data.candidate));
            } catch (e) {
                console.error("Error adding ice candidate", e);
            }
        };

        const handleCallAccepted = (data) => {
            if (callStatus === 'calling' && data.to === userName) {
                setCallPartnerData(data.from);
                setCallStatus('connecting'); // Change state to connect
                startCall(true, data.from); // We are the caller, we start WebRTC offer to the first person who accepted
            }
        };

        const handleCallRejected = (data) => {
            if (callStatus === 'calling' && data.to === userName) {
                // Ignore if someone rejected, keep ringing others
            }
        };

        const handleCallEnded = (data) => {
            if (data.target === userName || data.sender === callPartnerData) {
                endCallAndCleanUp();
            }
        };

        socket.current.on('webrtc_offer', handleOffer);
        socket.current.on('webrtc_answer', handleAnswer);
        socket.current.on('webrtc_ice_candidate', handleIceCandidate);
        socket.current.on('callAccepted', handleCallAccepted);
        socket.current.on('callRejected', handleCallRejected);
        socket.current.on('callEnded', handleCallEnded);

        return () => {
            socket.current.off('webrtc_offer', handleOffer);
            socket.current.off('webrtc_answer', handleAnswer);
            socket.current.off('webrtc_ice_candidate', handleIceCandidate);
            socket.current.off('callAccepted', handleCallAccepted);
            socket.current.off('callRejected', handleCallRejected);
            socket.current.off('callEnded', handleCallEnded);
        };
    }, [socket, userName, callStatus, callPartnerData]);

    // Handle Accepting the call
    const acceptCall = () => {
        setCallStatus('in_call');
        setCallPartnerData(incomingCallData.caller);
        socket.current.emit('acceptCall', {
            to: incomingCallData.caller,
            from: userName
        });
        startCall(false, incomingCallData.caller);
    };

    // Handle Rejecting the call
    const rejectCall = () => {
        socket.current.emit('rejectCall', {
            to: incomingCallData.caller,
            from: userName
        });
        setCallStatus('idle');
    };

    // Handle User hanging up
    const hangUp = () => {
        socket.current.emit('endCall', {
            target: callPartnerData,
            sender: userName
        });
        endCallAndCleanUp();
    };

    const toggleMic = () => {
        if (localStreamRef.current) {
            const audioTrack = localStreamRef.current.getAudioTracks()[0];
            if (audioTrack) {
                audioTrack.enabled = !audioTrack.enabled;
                setMicOn(audioTrack.enabled);
            }
        }
    };

    const toggleVideo = () => {
        if (localStreamRef.current) {
            const videoTrack = localStreamRef.current.getVideoTracks()[0];
            if (videoTrack) {
                videoTrack.enabled = !videoTrack.enabled;
                setVideoOn(videoTrack.enabled);
            }
        }
    };

    if (callStatus === 'idle') return null;

    // INCOMING CALL MODAL
    if (callStatus === 'receiving_call') {
        return (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
                <div className="bg-white p-6 rounded-2xl shadow-2xl flex flex-col items-center w-80 animate-in fade-in zoom-in duration-300">
                    <div className="w-20 h-20 bg-green-100 text-green-600 rounded-full flex items-center justify-center mb-4">
                        <Phone className="w-10 h-10 animate-pulse" />
                    </div>
                    <h2 className="text-xl font-bold text-gray-800 mb-1">{incomingCallData?.caller} is calling...</h2>
                    <p className="text-sm text-gray-500 mb-8">Video Call</p>
                    <div className="flex gap-4 w-full">
                        <button onClick={rejectCall} className="flex-1 bg-red-500 hover:bg-red-600 text-white py-3 rounded-xl font-medium transition-colors flex items-center justify-center gap-2">
                            <PhoneOff className="w-5 h-5" /> Decline
                        </button>
                        <button onClick={acceptCall} className="flex-1 bg-green-500 hover:bg-green-600 text-white py-3 rounded-xl font-medium transition-colors flex items-center justify-center gap-2">
                            <Video className="w-5 h-5" /> Accept
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    // OUTGOING CALL MODAL / CONNECTING
    if (callStatus === 'calling' || callStatus === 'connecting') {
        return (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm">
                <div className="flex flex-col items-center">
                    <div className="w-24 h-24 bg-gray-800 rounded-full flex items-center justify-center mb-6 relative">
                        <div className="absolute inset-0 border-4 border-t-green-500 border-gray-600 rounded-full animate-spin"></div>
                        <Video className="w-10 h-10 text-white" />
                    </div>
                    <h2 className="text-2xl font-semibold text-white mb-2">
                        {callStatus === 'calling' ? 'Calling Room...' : `Connecting to ${callPartnerData}...`}
                    </h2>
                    <button onClick={hangUp} className="mt-8 bg-red-500 hover:bg-red-600 p-4 rounded-full text-white transition-transform hover:scale-110 shadow-lg">
                        <PhoneOff className="w-6 h-6" />
                    </button>
                </div>
            </div>
        );
    }

    // IN CALL VIEW
    return (
        <div className="fixed inset-0 z-50 bg-black flex flex-col animate-in fade-in duration-300">
            {/* Main Remote Video */}
            <div className="flex-1 relative bg-gray-900">
                <video 
                    ref={remoteVideoRef} 
                    autoPlay 
                    playsInline 
                    className="w-full h-full object-cover"
                />
                
                {/* Local Video Thumbnail */}
                <div className="absolute top-6 right-6 w-32 md:w-48 aspect-[3/4] bg-gray-800 rounded-2xl overflow-hidden border-2 border-gray-700 shadow-xl z-20">
                    <video 
                        ref={localVideoRef} 
                        autoPlay 
                        playsInline 
                        muted 
                        className="w-full h-full object-cover rotate-y-180"
                        style={{ transform: 'scaleX(-1)' }}
                    />
                </div>

                {/* Call Info */}
                <div className="absolute top-6 left-6 z-20">
                    <div className="bg-black/50 backdrop-blur-md px-4 py-2 rounded-full text-white/90 text-sm flex items-center gap-2">
                        <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></div>
                        {callPartnerData}
                    </div>
                </div>
            </div>

            {/* Controls */}
            <div className="h-24 bg-gradient-to-t from-black/80 to-transparent absolute bottom-0 left-0 right-0 p-6 flex justify-center items-center gap-6 z-20">
                <button onClick={toggleMic} className={`p-4 rounded-full transition-all ${micOn ? 'bg-white/20 hover:bg-white/30 text-white' : 'bg-red-500 text-white'}`}>
                    {micOn ? <Mic className="w-6 h-6" /> : <MicOff className="w-6 h-6" />}
                </button>
                
                <button onClick={hangUp} className="p-4 bg-red-600 hover:bg-red-700 rounded-full text-white shadow-lg transition-transform hover:scale-110">
                    <PhoneOff className="w-8 h-8" />
                </button>
                
                <button onClick={toggleVideo} className={`p-4 rounded-full transition-all ${videoOn ? 'bg-white/20 hover:bg-white/30 text-white' : 'bg-red-500 text-white'}`}>
                    {videoOn ? <Video className="w-6 h-6" /> : <VideoOff className="w-6 h-6" />}
                </button>
            </div>
        </div>
    );
}
