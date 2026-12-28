export default function ParliamentarianLoading() {
  return (
    <div
      aria-label="Carregando perfil do parlamentar"
      className="space-y-8"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="h-4 w-32 animate-pulse rounded bg-[#DDD6C7] dark:bg-[#273649]" />
        <div className="h-9 w-36 animate-pulse rounded bg-[#DDD6C7] dark:bg-[#273649]" />
      </div>

      <div className="border-b border-[#DDD6C7] pb-8 dark:border-[#273649]">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-start">
          <div className="flex items-start gap-4">
            <div className="h-16 w-16 shrink-0 animate-pulse rounded-full bg-[#DDD6C7] dark:bg-[#273649]" />
            <div className="space-y-2">
              <div className="h-7 w-56 animate-pulse rounded bg-[#DDD6C7] dark:bg-[#273649]" />
              <div className="h-4 w-44 animate-pulse rounded bg-[#E8EDF2] dark:bg-[#1D2A3A]" />
              <div className="h-5 w-32 animate-pulse rounded bg-[#E8EDF2] dark:bg-[#1D2A3A]" />
            </div>
          </div>

          <div className="flex items-center gap-6">
            <div className="space-y-1.5">
              <div className="h-3 w-20 animate-pulse rounded bg-[#E8EDF2] dark:bg-[#1D2A3A]" />
              <div className="h-9 w-16 animate-pulse rounded bg-[#DDD6C7] dark:bg-[#273649]" />
            </div>
            <div className="h-12 w-px bg-[#DDD6C7] dark:bg-[#273649]" />
            <div className="space-y-1.5">
              <div className="h-3 w-20 animate-pulse rounded bg-[#E8EDF2] dark:bg-[#1D2A3A]" />
              <div className="h-9 w-16 animate-pulse rounded bg-[#DDD6C7] dark:bg-[#273649]" />
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="h-[320px] animate-pulse rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] lg:col-span-5 dark:border-[#273649] dark:bg-[#151F2B]" />
        <div className="space-y-3 lg:col-span-7">
          {Array.from({ length: 5 }).map((_, i) => (
            <div
              key={i}
              className="h-20 animate-pulse rounded-sm border border-[#DDD6C7] bg-[#FAF8F3] dark:border-[#273649] dark:bg-[#151F2B]"
            />
          ))}
        </div>
      </div>
    </div>
  );
}
