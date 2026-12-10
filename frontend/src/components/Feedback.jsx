import { CircleAlert, LoaderCircle } from "lucide-react";

export function Spinner({ text = "กำลังโหลด..." }) {
  return (
    <p role="status" className="flex items-center gap-2 text-muted">
      <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
      {text}
    </p>
  );
}

export function ErrorBox({ children }) {
  if (!children) return null;
  return (
    <div role="alert" className="flex gap-2 rounded-sm border border-danger/40 bg-danger-bg p-3 text-sm text-danger">
      <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <div>{children}</div>
    </div>
  );
}
