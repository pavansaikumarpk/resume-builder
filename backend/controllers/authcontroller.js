const User = require('../models/usermodel');
const jwt = require('jsonwebtoken');
const { OAuth2Client } = require('google-auth-library');

let googleClient;
const getGoogleClient = () => googleClient ||= new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

const generateToken = (id) => {
    if (!process.env.JWT_SECRET) {
        throw new Error('JWT_SECRET is not configured');
    }

    return jwt.sign({ id }, process.env.JWT_SECRET, {
        expiresIn: '30d',
        algorithm: 'HS256',
    });
};

const isValidEmail = (email) => {
    return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
};

const registerUser = async (req, res) => {
    const username = typeof req.body.username === 'string' ? req.body.username.trim() : '';
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';

    if (!username || !email || !password) {
        return res.status(400).json({ message: 'Please fill in all fields.' });
    }

    if (username.length < 2 || username.length > 80) {
        return res.status(400).json({ message: 'Name must be between 2 and 80 characters.' });
    }

    if (!isValidEmail(email)) {
        return res.status(400).json({ message: 'Please enter a valid email address.' });
    }

    if (password.length < 6 || Buffer.byteLength(password, 'utf8') > 72) {
        return res.status(400).json({ message: 'Password must be at least 6 characters and at most 72 UTF-8 bytes.' });
    }

    try {
        const userExists = await User.findOne({ email });
        if (userExists) {
            return res.status(400).json({ message: 'User already exists. Please log in.' });
        }

        const user = await User.create({
            username,
            email,
            password,
            authProvider: 'local',
        });

        return res.status(201).json({
            _id: user._id,
            username: user.username,
            email: user.email,
            token: generateToken(user._id),
        });
    } catch (error) {
        console.error('Registration Error:', error.code || error.name);
        return res.status(500).json({ message: 'Server error during registration.' });
    }
};

const loginUser = async (req, res) => {
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';

    if (!isValidEmail(email) || !password) {
        return res.status(400).json({ message: 'Email and password are required.' });
    }

    try {
        const user = await User.findOne({ email }).select('_id username email password authProvider');

        if (user && user.authProvider !== 'google' && (await user.matchPassword(password))) {
            return res.json({
                _id: user._id,
                username: user.username,
                email: user.email,
                token: generateToken(user._id),
            });
        }

        return res.status(401).json({ message: 'Invalid email or password.' });
    } catch (error) {
        console.error('Login Error:', error.code || error.name);
        return res.status(500).json({ message: 'Server error during login.' });
    }
};

const googleAuth = async (req, res) => {
    try {
        const { token } = req.body;

        if (typeof token !== 'string' || !token || token.length > 12000) {
            return res.status(400).json({ message: 'Google credential is missing.' });
        }

        if (!process.env.GOOGLE_CLIENT_ID) {
            console.error('GOOGLE_CLIENT_ID is missing from the server environment.');
            return res.status(500).json({ message: 'Google authentication is not configured on the server.' });
        }

        const client = getGoogleClient();
        const ticket = await client.verifyIdToken({
            idToken: token,
            audience: process.env.GOOGLE_CLIENT_ID,
        });

        const payload = ticket.getPayload();
        const email = payload?.email?.trim().toLowerCase();
        const subject = payload?.sub;
        const name = (payload?.name?.trim() || email?.split('@')[0] || 'Google User').slice(0,80);

        if (!email || !isValidEmail(email) || typeof subject !== 'string' || !subject || payload?.email_verified !== true) {
            return res.status(401).json({ message: 'Google account email could not be verified.' });
        }

        let newAccount=false;
        let user = await User.findOne({ googleSubject: subject });
        if (!user) {
            const existing = await User.findOne({ email }).select('+googleSubject');
            if (existing) {
                // Do not silently link local accounts or reassign another Google identity.
                const authoritativeEmail = email.endsWith('@gmail.com') || Boolean(payload.hd);
                if (existing.authProvider !== 'google' || existing.googleSubject || !authoritativeEmail) {
                    return res.status(409).json({message:'Use your original sign-in method. Contact support if you cannot access your account.'});
                }
                // Existing Google accounts predate subject storage; bind once using a verified authoritative email.
                user = await User.findOneAndUpdate(
                    {_id:existing._id,authProvider:'google',googleSubject:{$exists:false}},
                    {$set:{googleSubject:subject}}, {new:true}
                );
                if (!user) return res.status(409).json({message:'Sign-in conflict. Please try again.'});
            } else {
                newAccount=true;
                user = await User.create({username:name.length>=2?name:'Google User',email,googleSubject:subject,authProvider:'google'});
            }
        }

        return res.status(200).json({
            newAccount,
            _id: user._id,
            username: user.username,
            email: user.email,
            token: generateToken(user._id),
        });
    } catch (error) {
        if (error.code === 11000) return res.status(409).json({message:'Sign-in conflict. Please try again.'});
        console.error('Google Authentication Error:', error.code || error.name);
        return res.status(401).json({ message: 'Google authentication failed.' });
    }
};

module.exports = { registerUser, loginUser, googleAuth };
