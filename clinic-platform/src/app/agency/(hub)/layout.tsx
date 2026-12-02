import { HubNav } from "../_components/HubNav";

export default function HubLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <HubNav />
      <main className="pb-24 md:pb-0 md:pl-60 print:p-0">
        <div className="mx-auto w-full max-w-6xl px-4 py-6 md:px-8 md:py-8 print:max-w-none print:p-0">{children}</div>
      </main>
    </>
  );
}
