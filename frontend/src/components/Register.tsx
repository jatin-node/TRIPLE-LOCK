
import { useState } from 'react'
import { ArrowRight } from 'lucide-react'
import PasswordField from './PasswordField'

interface RegisterProps {
    onRegister: (name: string, email: string, password: string) => void | Promise<void>
    onLogin: () => void
    error: string
    loading: boolean
}

function Register({ onRegister, onLogin, error, loading }: RegisterProps) {
    const [name, setName] = useState('')
    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [confirmPassword, setConfirmPassword] = useState('')
    const [validationError, setValidationError] = useState('')

    function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
        e.preventDefault()
        setValidationError('')

        if (loading) return

        if (password !== confirmPassword) {
            setValidationError('Passwords do not match.')
            return
        }

        if (password.length < 12) {
            setValidationError('Password must be at least 12 characters long.')
            return
        }

        onRegister(name.trim(), email.trim(), password)
    }

    return (
        <>
            <div className="eyebrow">USER AUTHENTICATION APPLICATION</div>
            <h1>Create your account</h1>
            <p className="subtitle">
                Register and secure your account with an authenticator.
            </p>

            <form onSubmit={handleSubmit}>
                <label htmlFor="register-name">Full name</label>
                <input
                    id="register-name"
                    type="text"
                    placeholder="Enter your full name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                />

                <label htmlFor="register-email">Organizational email</label>
                <input
                    id="register-email"
                    type="email"
                    placeholder="name@organization.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                />

                <PasswordField
                    id="register-password"
                    label="Password"
                    value={password}
                    onChange={setPassword}
                    autoComplete="new-password"
                />

                <PasswordField
                    id="confirm-password"
                    label="Confirm password"
                    value={confirmPassword}
                    onChange={setConfirmPassword}
                    placeholder="Re-enter your password"
                    autoComplete="new-password"
                />

                {(validationError || error) && (
                    <p className="inline-error">{validationError || error}</p>
                )}

                <button className="primary-button" type="submit" disabled={loading}>
                    {loading ? 'Creating account...' : 'Create account'}
                    {!loading && <ArrowRight size={17} />}
                </button>
            </form>

            <p className="switch-mode">
                Already have an account?{' '}
                <button type="button" onClick={onLogin}>
                    Sign in
                </button>
            </p>
        </>
    )
}

export default Register
