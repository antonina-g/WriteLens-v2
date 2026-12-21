import type { Metadata } from "next";
import AuthScreen from "@/components/auth-screen";

export const metadata: Metadata = {
  title: "Регистрация — WriteLens",
};

export default function RegisterPage() {
  return <AuthScreen initialMode="register" />;
}
