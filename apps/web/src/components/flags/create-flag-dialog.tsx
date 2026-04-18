import { useState } from "react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { FlagCategoryValues, type FlagCategory } from "@retroscope/protocol";
import { useCreateFlag } from "@/hooks/use-sprint";
import { CATEGORY_META } from "./flag-category-icon";
import { toast } from "sonner";

const FormSchema = z.object({
  category: z.enum(FlagCategoryValues),
  label: z.string().min(1, "Label is required"),
  note: z.string().nullable(),
  file_path: z.string().min(1),
  line_start: z.coerce.number().int().nonnegative().default(0),
  line_end: z.coerce.number().int().nonnegative().default(0),
});
type FormValues = z.infer<typeof FormSchema>;

export function CreateFlagDialog({
  open,
  onOpenChange,
  teamId,
  sprintId,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  teamId: string;
  sprintId: string;
}) {
  const [category, setCategory] = useState<FlagCategory>("attention");
  const create = useCreateFlag();
  const form = useForm<FormValues>({
    resolver: zodResolver(FormSchema),
    defaultValues: {
      category: "attention",
      label: "",
      note: "",
      file_path: "",
      line_start: 0,
      line_end: 0,
    },
  });

  async function onSubmit(values: FormValues) {
    try {
      await create.mutateAsync({
        team_id: teamId,
        sprint_id: sprintId,
        category: values.category,
        label: values.label,
        note: values.note || null,
        psi_path: `manual://${values.file_path}`,
        file_path: values.file_path,
        git_blob_sha: "manual",
        line_start: values.line_start,
        line_end: values.line_end || values.line_start,
      });
      toast.success("Flag created");
      form.reset();
      onOpenChange(false);
    } catch (e) {
      toast.error("Couldn't create flag", {
        description: (e as Error).message,
      });
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New flag</DialogTitle>
          <DialogDescription>
            Manually record a moment worth discussing at the retrospective.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="space-y-4"
          noValidate
        >
          <div className="space-y-2">
            <Label>Category</Label>
            <Select
              value={category}
              onValueChange={(v) => {
                setCategory(v as FlagCategory);
                form.setValue("category", v as FlagCategory);
              }}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {FlagCategoryValues.map((c) => (
                  <SelectItem key={c} value={c}>
                    {CATEGORY_META[c].label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="label">Summary</Label>
            <Input
              id="label"
              placeholder="What's the one-line reminder?"
              {...form.register("label")}
            />
            {form.formState.errors.label && (
              <p className="text-xs text-destructive">
                {form.formState.errors.label.message}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="note">Note (optional)</Label>
            <Textarea
              id="note"
              placeholder="Extra context for the retro…"
              rows={3}
              {...form.register("note")}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="file">File path</Label>
            <Input
              id="file"
              placeholder="src/payment/processor.kt"
              {...form.register("file_path")}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="line_start">Line start</Label>
              <Input
                id="line_start"
                type="number"
                min={0}
                {...form.register("line_start")}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="line_end">Line end</Label>
              <Input
                id="line_end"
                type="number"
                min={0}
                {...form.register("line_end")}
              />
            </div>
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
              {create.isPending ? "Creating…" : "Create flag"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
