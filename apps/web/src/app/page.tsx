import { SignedIn, SignedOut, SignInButton } from '@clerk/nextjs';
import { KiraApp } from '@/components/kira/KiraApp';

export default function Home() {
  return (
    <main className="h-screen w-full bg-gray-50">
      <SignedIn>
        <KiraApp />
      </SignedIn>
      <SignedOut>
        <div className="flex h-full flex-col items-center justify-center gap-6 bg-gray-900 text-white">
          <div className="text-center">
            <h1 className="text-4xl font-bold">Kira</h1>
            <p className="mt-2 text-gray-400">Your AI-native second brain.</p>
          </div>
          <SignInButton mode="modal">
            <button className="rounded-full bg-white px-6 py-2 text-sm font-medium text-black transition-transform hover:scale-105 active:scale-95">
              Sign In
            </button>
          </SignInButton>
        </div>
      </SignedOut>
    </main>
  );
}
