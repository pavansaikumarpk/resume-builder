import React, { useState, useRef } from 'react';
import { useAuthStore } from '../store/useAuthStore';
import { Link, useNavigate } from 'react-router-dom';
import { GoogleAuthButton } from './GoogleAuthButton';
import FeedbackPanel from '../components/FeedbackPanel';
import { AuthLayout } from './AuthLayout';
import { Mail, Lock, Loader2, ArrowRight } from 'lucide-react';

const AuthInput = ({ label, icon: Icon, type, value, onChange }) => (
  <div className="relative group w-full mb-4">
    <Icon className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-600 group-focus-within:text-indigo-500 transition-colors z-10" size={18} />
    <input
      type={type}
      id={'login-' + type}
      name={type}
      autoComplete={type === 'password' ? 'current-password' : 'email'}
      autoCapitalize={type==='email'?'none':undefined}
      value={value}
      onChange={onChange}
      required
      className="w-full bg-white border border-slate-200 rounded-xl pt-6 pb-2 pl-11 pr-4 text-base sm:text-sm font-medium text-slate-800 outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 transition-all peer shadow-sm"
      placeholder=" "
    />
    <label htmlFor={'login-' + type} className="absolute left-11 text-slate-600 text-[10px] font-bold uppercase tracking-wider transition-all duration-200 ease-in-out pointer-events-none peer-placeholder-shown:text-sm peer-placeholder-shown:font-normal peer-placeholder-shown:normal-case peer-placeholder-shown:top-1/2 peer-placeholder-shown:-translate-y-1/2 peer-focus:top-3 peer-focus:-translate-y-0 peer-focus:text-[10px] peer-focus:font-bold peer-focus:uppercase peer-focus:text-indigo-600 top-3 -translate-y-0">
      {label}
    </label>
  </div>
);

export const LoginPage = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const { login, googleAuth, isLoading } = useAuthStore();
  const navigate = useNavigate();
  const pending = useRef(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (pending.current) return;
    pending.current = true;
    setError('');

    const result = await login(email, password);
    pending.current = false;

    if (result.success) {
      navigate('/dashboard', { replace: true });
    } else {
      setError(result.message || 'Failed to login. Check your credentials.');
    }
  };

  const handleGoogleSuccess = async (credentialResponse) => {
    setError('');

    if (!credentialResponse?.credential) {
      setError('Google did not return a login credential. Please try again.');
      return;
    }

    if (pending.current) return;
    pending.current = true;
    const result = await googleAuth(credentialResponse.credential);
    pending.current = false;

    if (result.success) {
      navigate('/dashboard', { replace: true });
    } else {
      setError(result.message || 'Google Authentication failed.');
    }
  };

  return (
    <AuthLayout title="Welcome back" subtitle="Enter your credentials to access your workspace.">
      {error && <div role="alert" className="mb-6 p-3 bg-red-50 text-red-600 text-sm font-bold rounded-lg border border-red-100">{error}</div>}

      <div className="w-full mb-6 flex justify-center">
        <GoogleAuthButton mode="login" onSuccess={handleGoogleSuccess} onError={setError} disabled={isLoading}/>
      </div>

      <div className="flex items-center gap-4 mb-6">
        <div className="h-px bg-slate-200 flex-1"></div>
        <span className="text-xs font-bold text-slate-600 uppercase tracking-widest">Or sign in with email</span>
        <div className="h-px bg-slate-200 flex-1"></div>
      </div>

      <form onSubmit={handleSubmit} aria-busy={isLoading} className="flex flex-col">
        <AuthInput label="Email Address" icon={Mail} type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <AuthInput label="Password" icon={Lock} type="password" value={password} onChange={(e) => setPassword(e.target.value)} />

        <button
          type="submit"
          disabled={isLoading}
          className="w-full mt-2 py-3.5 bg-slate-900 hover:bg-black text-white rounded-xl font-bold text-sm shadow-lg hover:shadow-xl hover:-translate-y-0.5 transition-all flex items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed"
        >
          {isLoading ? <><Loader2 size={18} className="animate-spin" /> Signing in…</> : 'Sign In'}
          {!isLoading && <ArrowRight size={18} />}
        </button>
      </form>

      <div className="mt-3"><a className="text-sm text-blue-700 underline" href="/#support">Contact support</a><FeedbackPanel source="login" initialCategory="authentication" label={error?"Report a login problem":"Having trouble? Send feedback"} question="What went wrong with sign-in?"/></div>
      <p className="mt-8 text-center text-sm font-medium text-slate-500">
        Don't have an account?{' '}
        <Link to="/signup" className="font-bold text-indigo-600 hover:text-indigo-800 transition-colors">
          Create one now
        </Link>
      </p>
    </AuthLayout>
  );
};
