import { useTheme } from "next-themes";
import { Toaster as Sonner, toast } from "sonner";

type ToasterProps = React.ComponentProps<typeof Sonner>;

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme();

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      position="bottom-center"
      className="toaster group"
      toastOptions={{
        classNames: {
          toast:
            "group toast group-[.toaster]:rounded-extra-small group-[.toaster]:border-transparent group-[.toaster]:bg-inverse-surface group-[.toaster]:text-inverse-on-surface group-[.toaster]:text-body-medium group-[.toaster]:shadow-elevation-3",
          description: "group-[.toast]:text-inverse-on-surface/80",
          actionButton: "group-[.toast]:bg-transparent group-[.toast]:text-inverse-primary group-[.toast]:text-label-large",
          cancelButton: "group-[.toast]:bg-transparent group-[.toast]:text-inverse-on-surface",
        },
      }}
      {...props}
    />
  );
};

export { Toaster, toast };
