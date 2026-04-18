import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import type { Flag } from "@retroscope/protocol";
import { useCreateActionItem } from "@/hooks/use-sprint";
import { toast } from "sonner";
import { useState } from "react";
import { cn } from "@/lib/cn";

const FormSchema = z.object({
  title: z.string().min(1, "Title is required"),
  description: z.string().optional(),
  external_ref: z.string().optional(),
});
type FormValues = z.infer<typeof FormSchema>;

export function CreateActionItemDialog({
  open,
  onOpenChange,
  teamId,
  sprintId,
  flags,
  prefillTitle,
  prefillFlagIds,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  teamId: string;
  sprintId: string;
  flags: Flag[];
  prefillTitle?: string;
  prefillFlagIds?: string[];
}) {
  const [selected, setSelected] = useState<Set<string>>(
    new Set(prefillFlagIds ?? []),
  );
  const form = useForm<FormValues>({
    resolver: zodResolver(FormSchema),
    defaultValues: {
      title: prefillTitle ?? "",
      description: "",
      external_ref: "",
    },
  });
  const create = useCreateActionItem();

  async function onSubmit(values: FormValues) {
    try {
      await create.mutateAsync({
        team_id: teamId,
        sprint_id: sprintId,
        title: values.title,
        description: values.description || null,
        external_ref: values.external_ref || null,
        target_flag_ids: Array.from(selected),
      });
      toast.success("Action item created");
      form.reset();
      setSelected(new Set());
      onOpenChange(false);
    } catch (e) {
      toast.error("Couldn't create item", {
        description: (e as Error).message,
      });
    }
  }

  function toggleFlag(id: string) {
    setSelected((prev) => {
      const copy = new Set(prev);
      if (copy.has(id)) copy.delete(id);
      else copy.add(id);
      return copy;
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Create action item</DialogTitle>
          <DialogDescription>
            Link it to flags so next sprint's data can tell you if it worked.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="space-y-4"
          noValidate
        >
          <div className="space-y-2">
            <Label htmlFor="title">Title</Label>
            <Input
              id="title"
              placeholder="What are we going to do about it?"
              {...form.register("title")}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="desc">Details</Label>
            <Textarea
              id="desc"
              rows={3}
              placeholder="Owner, deadline, how we'll know it worked…"
              {...form.register("description")}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="ref">External ref (optional)</Label>
            <Input
              id="ref"
              placeholder="JIRA-123, GH#456…"
              {...form.register("external_ref")}
            />
          </div>

          <div className="space-y-2">
            <Label>Linked flags</Label>
            {flags.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No flags to link yet.
              </p>
            ) : (
              <div className="max-h-48 space-y-1 overflow-y-auto rounded-lg border border-border p-2 scrollbar-thin">
                {flags.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => toggleFlag(f.id)}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-md px-2 py-1.5 text-left text-sm transition-colors hover:bg-muted",
                      selected.has(f.id) && "bg-primary/10",
                    )}
                  >
                    <Badge variant={f.category as "attention"} className="shrink-0">
                      {f.category}
                    </Badge>
                    <span className="truncate">{f.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={create.isPending}>
              {create.isPending ? "Creating…" : "Create"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
