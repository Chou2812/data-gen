'use client';

import Button from '@/components/ui/Button';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { decrement, increment, reset } from '@/store/slices/counterSlice';

export default function Home() {
  const count = useAppSelector((state) => state.counter.value);
  const dispatch = useAppDispatch();

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 p-8">
      <h1 className="text-3xl font-bold tracking-tight">data-gen</h1>
      <p className="text-gray-500 dark:text-gray-400">Next.js · Tailwind v4 · Redux Toolkit</p>

      <div className="flex flex-col items-center gap-4 rounded-xl border p-8">
        <span className="font-mono text-5xl font-semibold tabular-nums">{count}</span>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => dispatch(decrement())}>
            −
          </Button>
          <Button onClick={() => dispatch(increment())}>+</Button>
          <Button variant="ghost" onClick={() => dispatch(reset())}>
            Reset
          </Button>
        </div>
      </div>
    </main>
  );
}
