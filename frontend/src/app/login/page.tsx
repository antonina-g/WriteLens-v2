import type { Metadata } from "next";
import AuthScreen from "@/components/auth-screen";

export const metadata: Metadata = {
  title: "Вход — WriteLens",
};

export default function LoginPage() {
  return <AuthScreen initialMode="login" />;
}
