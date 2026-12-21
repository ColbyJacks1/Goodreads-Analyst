import { cn } from "@/lib/utils"

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      className={cn("bg-sand animate-pulse rounded-[26px]", className)}
      {...props}
    />
  )
}

export { Skeleton }
