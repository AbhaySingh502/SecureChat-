import { io } from 'socket.io-client';

export function connectWS() {
    // Dynamically connect to whatever IP is in the URL browser address bar
    const serverUrl = `http://${window.location.hostname}:4600`;
    return io(serverUrl);
}
