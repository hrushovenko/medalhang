import type { FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useLogin } from "../auth";
import { FormError } from "../components/FieldError";
import { formText } from "../form";

export function LoginPage() {
  const login = useLogin();
  const navigate = useNavigate();

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    login.mutate(
      { email: formText(form, "email"), password: formText(form, "password") },
      { onSuccess: () => void navigate("/") },
    );
  }

  return (
    <div className="auth">
      <h1>Log in</h1>
      <form className="card form" onSubmit={onSubmit}>
        <label>
          Email
          <input name="email" type="email" autoComplete="email" required />
        </label>
        <label>
          Password
          <input name="password" type="password" autoComplete="current-password" required />
        </label>
        <FormError error={login.error} />
        <button type="submit" className="btn" disabled={login.isPending}>
          {login.isPending ? "Logging in…" : "Log in"}
        </button>
      </form>
      <p>
        No account? <Link to="/register">Sign up</Link>
      </p>
    </div>
  );
}
