'use client';

import { useEffect } from 'react';
import { Link } from 'next-view-transitions';
import { AlertCircle } from 'lucide-react';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Erro capturado pelo Error Boundary:', error);
  }, [error]);

  return (
    <div className="mx-auto my-12 flex max-w-lg flex-col items-center rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] px-6 py-12 text-center dark:border-[#273649] dark:bg-[#151F2B]">
      <AlertCircle
        aria-hidden="true"
        className="mb-3 h-8 w-8 text-[#B33A3A] dark:text-[#DF6A6A]"
      />
      <h1 className="font-serif text-2xl font-semibold text-[#1B2430] dark:text-[#E8EDF2]">
        Não foi possível carregar esta página
      </h1>
      <p className="mt-2 text-sm text-[#57606A] dark:text-[#94A3B8]">
        Ocorreu uma falha temporária ao exibir os dados parlamentares. Você pode
        tentar novamente ou retornar à página inicial.
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={reset}
          className="min-h-10 cursor-pointer rounded bg-[#1A6B70] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#145559]"
        >
          Tentar novamente
        </button>
        <Link
          href="/"
          className="inline-flex min-h-10 items-center rounded border border-[#1B2430] bg-[#FAF8F3] px-4 py-2 text-xs font-medium text-[#1B2430] transition-colors hover:bg-[#1B2430] hover:text-white dark:border-[#E8EDF2] dark:bg-transparent dark:text-[#E8EDF2] dark:hover:bg-[#E8EDF2] dark:hover:text-[#0E151D]"
        >
          Voltar ao Início
        </Link>
      </div>
    </div>
  );
}
