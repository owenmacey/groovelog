import { Navbar } from "@/components/layout/Navbar";
import { SearchSkeleton } from "./SearchSkeleton";

export default function SearchLoading() {
  return (
    <div className="min-h-screen bg-bg-base">
      <Navbar />
      <SearchSkeleton />
    </div>
  );
}
