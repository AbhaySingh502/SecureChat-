import CryptoJS from 'crypto-js';

// Hardcoded secret key for demo purposes. 
// In a real app, this should be securely exchanged.
const SECRET_KEY = 'chat-app-super-secret-key-123!';

/**
 * Encrypts a string (text or base64) using AES.
 * @param {string} data - The data to encrypt.
 * @returns {string} - The encrypted CIPHER text.
 */
export const encryptData = (data) => {
    if (!data) return data;
    try {
        return CryptoJS.AES.encrypt(data, SECRET_KEY).toString();
    } catch (error) {
        console.error('Encryption failed:', error);
        return data; // fallback or handle error
    }
};

/**
 * Decrypts a cipher text string using AES.
 * @param {string} cipherText - The encrypted data.
 * @returns {string} - The decrypted plain text.
 */
export const decryptData = (cipherText) => {
    if (!cipherText) return cipherText;
    try {
        const bytes = CryptoJS.AES.decrypt(cipherText, SECRET_KEY);
        return bytes.toString(CryptoJS.enc.Utf8);
    } catch (error) {
        console.error('Decryption failed:', error);
        return cipherText; // fallback or handle error
    }
};
