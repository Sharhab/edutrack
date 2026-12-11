import { Suspense } from "react";
import LoginPageClient from "../login/LoginPageClient";

export default function SystemAccessPage() {
  return (
    <Suspense fallback={null}>
      <LoginPageClient superAdminAccess />
    </Suspense>
  );
}
