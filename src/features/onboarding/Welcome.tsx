import { useState } from 'react'
import ProgressDots from '../../components/ProgressDots.tsx'
import { isGoogleSignInOpen, signInWithGoogle } from '../auth/auth.ts'
import EmailScreen from '../auth/EmailScreen.tsx'
import './onboarding.css'

type WelcomeProps = {
  notice?: string | null
  /** Set when the app was opened from an invite link. */
  inviterName?: string | null
}

function Welcome({ notice = null, inviterName = null }: WelcomeProps) {
  const [usesEmail, setUsesEmail] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isBusy, setIsBusy] = useState(false)

  async function handleSignIn() {
    setError(null)
    setIsBusy(true)
    try {
      await signInWithGoogle()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Something went wrong. Try again.')
      setIsBusy(false)
    }
  }

  if (usesEmail) return <EmailScreen onBack={() => setUsesEmail(false)} />

  return (
    <main className="screen auth-screen">
      <ProgressDots step={1} total={2} />
      {notice && <p role="status">{notice}</p>}
      {inviterName && (
        <section className="card onboarding-invite" aria-labelledby="onboarding-invite-title">
          <h2 id="onboarding-invite-title">{inviterName} invited you</h2>
          <p>
            Sign in or create an account to accept. You will look out for each other on walks home.
            Nothing is shared before you accept.
          </p>
        </section>
      )}
      {/* Placeholder until the group has a logo and hero illustration. */}
      <div className="onboarding-hero">
        <img src={`${import.meta.env.BASE_URL}logo.svg`} alt="" />
      </div>
      <h1>Get home safe, your way</h1>
      <p>
        A friend follows your walk home. If you do not arrive, they get a link to see where you are.
      </p>

      <div className="screen-actions">
        {error && <p role="alert">{error}</p>}
        {/* No Apple or phone sign-in: both cost money. */}
        <button
          type="button"
          className="button-primary"
          disabled={isBusy || !isGoogleSignInOpen}
          onClick={handleSignIn}
        >
          Continue with Google
        </button>
        {!isGoogleSignInOpen && (
          <p className="onboarding-small">
            Google sign-in is not available yet. Use email instead.
          </p>
        )}
        <button type="button" className="button-link" onClick={() => setUsesEmail(true)}>
          Use email instead
        </button>
        {/* Not links yet: the Terms and Privacy statement are not written. */}
        <p className="onboarding-small">
          By continuing you agree to the Terms and the Privacy statement. We never sell your data
          and never ask for your contact book.
        </p>
      </div>
    </main>
  )
}

export default Welcome
