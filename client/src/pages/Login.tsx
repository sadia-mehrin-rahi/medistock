import { useState, type FormEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import { errorMessage, useLoginMutation } from "../store/api";
import { loggedIn, useAppDispatch, useAppSelector } from "../store";

export default function Login() {
  const token = useAppSelector((s) => s.auth.token);
  const dispatch = useAppDispatch();
  const [login, { isLoading, error }] = useLoginMutation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  if (token) return <Navigate to="/" replace />;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    try {
      dispatch(loggedIn(await login({ email, password }).unwrap()));
    } catch {
      // Error is shown from the mutation state below.
    }
  }

  return (
    <div className="auth-page">
      <form className="card auth-card" onSubmit={onSubmit}>
        <h1>MediStock</h1>
        <p className="muted">Sign in to manage medicine stock</p>
        <label>
          Email
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
        </label>
        <label>
          Password
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </label>
        {error && <p className="error">{errorMessage(error)}</p>}
        <button className="primary" disabled={isLoading}>{isLoading ? "Signing in..." : "Sign in"}</button>
        <p className="muted">
          No account? <Link to="/register">Create one</Link>
        </p>
      </form>
    </div>
  );
}
