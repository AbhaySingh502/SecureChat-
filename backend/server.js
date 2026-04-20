import { createServer } from 'node:http';
import express from 'express';
import { Server } from 'socket.io';

const app = express();

const server = createServer(app);

const io = new Server(server, {
    cors: {
        origin: '*',
    },
    maxHttpBufferSize: 1e8, // 100 MB limit instead of 1MB
});

const ROOM = 'Computer network - group';

io.on('connection', (socket) => {
    console.log('a user connected', socket.id);

    socket.on('joinRoom', async (userName) => {
        console.log(`${userName} is joining the group.`);

        await socket.join(ROOM);

        socket.to(ROOM).emit('roomNotice', {
            type: "system",
            text: `${userName} joined the chat`
        });
    });

    socket.on('chatMessage', (msg) => {
        socket.to(ROOM).emit('chatMessage', msg);
    });
    socket.on('disconnect', () => {
        if (socket.userName) {
            socket.to(ROOM).emit('roomNotice', {
                type: "system",
                text: `${socket.userName} left the chat`
            });
        }
    });
    socket.on('typing', (userName) => {
        socket.to(ROOM).emit('typing', userName);
    });

    socket.on('stopTyping', (userName) => {
        socket.to(ROOM).emit('stopTyping', userName);
    });

    socket.on('recording', (userName) => {
        socket.to(ROOM).emit('recording', userName);
    });

    socket.on('stopRecording', (userName) => {
        socket.to(ROOM).emit('stopRecording', userName);
    });

    // --- Message Sync Routines ---
    const messageEvents = ['addReaction', 'editMessage', 'deleteMessage', 'messageDelivered', 'messageSeen'];
    messageEvents.forEach((ev) => {
        socket.on(ev, (data) => socket.to(ROOM).emit(ev, data));
    });

    // --- WebRTC Video Call Signaling ---
    socket.on('callRoom', (data) => {
        socket.to(ROOM).emit('incomingCall', data);
    });
    socket.on('acceptCall', (data) => {
        socket.to(ROOM).emit('callAccepted', data);
    });
    socket.on('answer', (data) => {
        socket.to(ROOM).emit('answer', data);
    });

    socket.on('ice-candidate', (data) => {
        socket.to(ROOM).emit('ice-candidate', data);
    });

    // --- WebRTC Screen Share Signaling (Mesh Topology) ---
    socket.on('startScreenShare', (data) => {
        socket.to(ROOM).emit('startScreenShare', data);
    });

    socket.on('stopScreenShare', (data) => {
        socket.to(ROOM).emit('stopScreenShare', data);
    });

    socket.on('joinScreenShare', (data) => {
        socket.to(ROOM).emit('joinScreenShare', data);
    });

    socket.on('screenShareOffer', (data) => {
        socket.to(ROOM).emit('screenShareOffer', data);
    });

    socket.on('screenShareAnswer', (data) => {
        socket.to(ROOM).emit('screenShareAnswer', data);
    });

    socket.on('screenShareIceCandidate', (data) => {
        socket.to(ROOM).emit('screenShareIceCandidate', data);
    });

    socket.on('rejectCall', (data) => {
        socket.to(ROOM).emit('callRejected', data);
    });
    socket.on('endCall', (data) => {
        socket.to(ROOM).emit('callEnded', data);
    });
    socket.on('webrtc_offer', (data) => {
        socket.to(ROOM).emit('webrtc_offer', data);
    });
    socket.on('webrtc_answer', (data) => {
        socket.to(ROOM).emit('webrtc_answer', data);
    });
    socket.on('webrtc_ice_candidate', (data) => {
        socket.to(ROOM).emit('webrtc_ice_candidate', data);
    });

    // --- Whiteboard Synchronization ---
    socket.on('draw', (data) => {
        socket.to(ROOM).emit('draw', data);
    });

    socket.on('clearBoard', () => {
        socket.to(ROOM).emit('clearBoard');
    });
});

app.get('/', (req, res) => {
    res.send('<h1>Hello world</h1>');
});

server.listen(4600, () => {
    console.log('server running at http://localhost:4600');
});
