"use client";

import { useActionState } from "react";
import { Button, TextLink } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { FormError } from "@/components/ui/form-error";
import { PasswordField } from "@/components/ui/password-field";
import { signInAction } from "./actions";

export function SignInForm({ next }: { next: string | null }) {
  const [state, action, pending] = useActionState(signInAction, {
    email: "",
    error: "",
  });
  return (
    <form action={action} className="flex w-full flex-col gap-16">
      {next && <input type="hidden" name="next" value={next} />}
      <TextField
        label="Email"
        name="email"
        type="email"
        autoComplete="username"
        defaultValue={state.email}
      />
      <PasswordField
        label="Password"
        name="password"
        autoComplete="current-password"
      />
      <FormError>{state.error}</FormError>
      <Button type="submit" wide pending={pending && "Signing in"}>
        Sign in
      </Button>
      <p>
        <TextLink href="/forgot-password">Forgot your password?</TextLink>
      </p>
    </form>
  );
}
