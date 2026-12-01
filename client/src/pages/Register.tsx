import { useState, type FormEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import { errorMessage, useRegisterMutation } from "../store/api";
import { loggedIn, useAppDispatch, useAppSelector } from "../store";

export default function Register() {
  const token = useAppSelector((s) => s.auth.token);
  const dispatch = useAppDispatch();
  const [register, { isLoading, error }] = useRegisterMutation();
  const [form, setForm] = useState({ name: "", email: "", password: "" });

  if (token) return <Navigate to="/" replace />;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    try {
      dispatch(loggedIn(await register(form).unwrap()));
    } catch {
      // Shown below.
    }
  }

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm({ ...form, [key]: e.target.value });

  return (
    <div className="auth-page">
      <form className="card auth-card" onSubmit={onSubmit}>
        <h1>Create account</h1>
        <label>
          Name
          <input value={form.name} onChange={set("name")} required minLength={2} />
        </label>
        <label>
          Email
          <input type="email" value={form.email} onChange={set("email")} required />
        </label>
        <label>
          Password
          <input type="password" value={form.password} onChange={set("password")} required minLength={8} />
        </label>
        {error && <p className="error">{errorMessage(error)}</p>}
        <button className="primary" disabled={isLoading}>{isLoading ? "Creating..." : "Create account"}</button>
        <p className="muted">
          Already registered? <Link to="/login">Sign in</Link>
        </p>
      </form>
    </div>
  );
}
