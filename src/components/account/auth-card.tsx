import { Container } from "@/components/shared/section";

export function AuthCard({ title, intro, children, footer }: { title: string; intro?: React.ReactNode; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <Container className="grid max-w-[480px] py-12 md:py-16">
      <h1 className="font-display text-display-lg font-semibold">{title}</h1>
      {intro && <p className="mt-2 text-fg-muted">{intro}</p>}
      <div className="mt-6 rounded-lg border border-border bg-surface p-5 shadow-1 md:p-6">{children}</div>
      {footer && <div className="mt-5 text-center text-sm text-fg-muted">{footer}</div>}
    </Container>
  );
}

export const LOGIN_ERRORS: Record<string, string> = {
  "link-expired": "That link has expired or was already used. Please try again.",
  cancelled: "Sign-in was cancelled. Please try again.",
  google: "Google sign-in isn't available right now. Please use your email and password, or try again later.",
  "not-connected": "Accounts aren't switched on yet. You can still order and track with your order code.",
};
