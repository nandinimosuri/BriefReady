import React, { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AlertTriangle, ArrowRight, Briefcase, CheckCircle2, Lock, Mail, Sparkles, Users, Zap } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { healthAPI } from '../services/api'
import { extractErrorMessage } from '../utils/formatters'

export default function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [apiWarning, setApiWarning] = useState('')
  const [wakingNotice, setWakingNotice] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    const onApiStatus = (e) => {
      const st = e.detail?.status
      if (st === 'waking') setWakingNotice(e.detail?.detail || 'Waking up backend service...')
      else setWakingNotice('')
    }
    window.addEventListener('briefready:api-status', onApiStatus)
    healthAPI
      .check()
      .then((res) => {
        if (res?.database === 'disconnected') {
          setApiWarning('Backend API is running, but the database is disconnected.')
        } else {
          setApiWarning('')
        }
      })
      .catch((err) => {
        setApiWarning(extractErrorMessage(err))
      })
    return () => window.removeEventListener('briefready:api-status', onApiStatus)
  }, [])

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await login(email, password)
      navigate('/dashboard')
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to sign in. Please check your credentials.'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-[#f6f4ff]">
      {/* Left Brand & Collaboration Visual Panel */}
      <div className="lg:col-span-7 flex flex-col justify-between bg-gradient-to-br from-[#1f1047] via-[#2b1560] to-[#3a1d7d] text-white p-6 sm:p-10 xl:p-12 relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 -left-16 h-64 w-64 rounded-full bg-violet-400/20 blur-3xl animate-float-slow"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 right-0 h-72 w-72 rounded-full bg-fuchsia-400/20 blur-3xl animate-float-delayed"
        />

        <div className="relative z-10 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-3 group">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#8b5cf6] to-[#c026d3] font-bold text-lg shadow-md transition-transform group-hover:scale-105">
              <Zap className="h-5 w-5 fill-current text-white" />
            </div>
            <div>
              <span className="font-display text-xl sm:text-2xl font-extrabold tracking-tight block leading-none">
                BriefReady
              </span>
              <p className="mt-1 text-xs font-medium text-violet-200">
                From Project Clarity to Continuous Scope Management.
              </p>
            </div>
          </Link>
        </div>

        <div className="relative z-10 my-6 lg:my-8 space-y-5">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-white/15 px-3 py-1 text-[11px] font-bold text-violet-200 mb-3">
              <Sparkles className="h-3.5 w-3.5 text-fuchsia-300" />
              AI-Powered Project Collaboration
            </div>
            <h1 className="font-display text-2xl sm:text-3xl xl:text-4xl font-extrabold leading-tight">
              Where Client Ideas Meet Freelancer Expertise.
            </h1>
            <p className="mt-2 text-violet-100/85 text-sm sm:text-base leading-relaxed max-w-2xl">
              Plan smarter, collaborate better, and deliver projects confidently with AI-powered project management.
            </p>
          </div>

          {/* Left-Side Uncropped Collaboration Image Showcase */}
          <div className="rounded-2xl border border-white/20 bg-white/95 p-2 shadow-elevated backdrop-blur-sm">
            <img
              src="/images/briefready-hero-collaboration.jpg"
              alt="BriefReady Client and Freelancer collaborating with AI brief generation, budget estimation, scope analysis, and real-time updates"
              className="w-full h-auto rounded-xl object-contain"
            />
          </div>

          <div className="flex flex-wrap gap-2.5">
            <Link
              to="/register?role=client"
              className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-bold text-[#22104a] shadow-sm hover:bg-violet-50 transition"
            >
              <Users className="h-3.5 w-3.5 text-violet-700" />
              Get Started as Client
            </Link>
            <Link
              to="/register?role=freelancer"
              className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2 text-xs font-bold text-white hover:bg-white/20 transition"
            >
              <Briefcase className="h-3.5 w-3.5 text-violet-200" />
              Join as Freelancer
            </Link>
          </div>
        </div>

        <div className="relative z-10 flex flex-wrap items-center gap-4 text-xs text-violet-200/80">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" />
            AI Brief &amp; Feasibility Estimation
          </span>
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" />
            Real-Time Scope &amp; Change Orders
          </span>
        </div>
      </div>

      {/* Right Form Panel */}
      <div className="lg:col-span-5 flex items-center justify-center p-6 sm:p-10 bg-[#f6f4ff]">
        <div className="w-full max-w-md space-y-6">

          <div className="saas-card p-7 sm:p-8">
            <h2 className="text-2xl font-bold text-slate-900">Sign in to BriefReady</h2>
            <p className="mt-1 text-sm text-slate-500">
              Log in with your registered Client or Freelancer account.
            </p>

            {wakingNotice && (
              <div className="mt-4 rounded-xl border border-electric-200 bg-electric-50 px-4 py-3 text-xs font-medium text-electric-800">
                {wakingNotice}
              </div>
            )}

            {apiWarning && (
              <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                <span>{apiWarning}</span>
              </div>
            )}

            {error && (
              <div role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label htmlFor="login-email" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                  <input
                    id="login-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@company.com"
                    className="input-field pl-10"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="login-password" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                  <input
                    id="login-password"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="input-field pl-10"
                  />
                </div>
              </div>

              <button type="submit" disabled={loading} className="btn-primary w-full py-3">
                {loading ? 'Signing in...' : 'Sign In'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          </div>

          <p className="text-center text-sm text-slate-600">
            Don&apos;t have an account?{' '}
            <Link to="/register" className="font-semibold text-electric-600 hover:underline">
              Register as Client or Freelancer
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}
