"use client";

import { useActionState, useEffect, useId, useRef } from "react";
import { subscribeToNewsletter, type FormState } from "@/lib/actions";
import { useToast } from "@/components/toast-provider";

const initialState: FormState = {
  ok: false,
  message: ""
};

export function FooterNewsletterForm() {
  const { showToast } = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const emailId = useId();
  const [state, formAction, pending] = useActionState(
    subscribeToNewsletter,
    initialState
  );

  useEffect(() => {
    if (!state.message) return;

    showToast({
      title: state.ok ? "You are on the list" : "Check your details",
      message: state.message,
      tone: state.ok ? "success" : "error"
    });

    if (state.ok) {
      formRef.current?.reset();
    }
  }, [showToast, state.message, state.ok]);

  return (
    <form ref={formRef} action={formAction} className="footer-newsletter-form">
      <div className="footer-nl-fields">
        <input
          name="name"
          type="text"
          placeholder="First name (optional)"
          autoComplete="given-name"
          className="footer-nl-input"
        />
        <input
          id={emailId}
          name="email"
          type="email"
          placeholder="Email address"
          required
          autoComplete="email"
          className="footer-nl-input"
        />
        <button
          type="submit"
          disabled={pending}
          className="btn btn-yellow footer-nl-btn"
          aria-label="Subscribe to newsletter"
        >
          <span>{pending ? "Joining..." : "Subscribe"}</span>
          <span className="arrow">↗</span>
        </button>
      </div>
      <div className="footer-nl-meta">
        <span className="footer-nl-dot" />
        <span>Free bi-weekly notes. No spam. Unsubscribe anytime.</span>
      </div>
    </form>
  );
}
