import { Suspense } from "react";
import { Loading } from "@/components/page-head";
import EssayDetail from "./essay-detail";

// Suspense нужен Next 16 (cacheComponents) для динамического [id]
export default function EssayPage() {
  return (
    <Suspense fallback={<Loading />}>
      <EssayDetail />
    </Suspense>
  );
}
