import type { FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useRegister } from "../auth";
import { fieldError, FormError } from "../components/FieldError";
import { formText } from "../form";

export function RegisterPage() {
  const register = useRegister();
  const navigate = useNavigate();

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    register.mutate(
      {
        displayName: formText(form, "displayName"),
        email: formText(form, "email"),
        password: formText(form, "password"),
      },
      { onSuccess: () => void navigate("/") },
    );
  }

  const passwordError = fieldError(register.error, "password");

  return (
    <div className="auth">
      <h1>Create account</h1>
      <form className="card form" onSubmit={onSubmit}>
        <label>
          Name
          <input name="displayName" autoComplete="name" required />
        </label>
        <label>
          Email
          <input name="email" type="email" autoComplete="email" required />
        </label>
        <label>
          Password
          <input
            name="password"
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
            aria-describedby="password-hint"
            aria-invalid={passwordError ? true : undefined}
          />
          <small id="password-hint" className="muted">
            {passwordError ?? "At least 8 characters"}
          </small>
        </label>
        <FormError error={register.error} />
        <button type="submit" className="btn" disabled={register.isPending}>
          {register.isPending ? "Creating…" : "Sign up"}
        </button>
      </form>
      <p>
        Already have an account? <Link to="/login">Log in</Link>
      </p>
    </div>
  );
}
