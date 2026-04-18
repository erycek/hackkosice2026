import type {
  ActionItem,
  ActionItemState,
  Flag,
} from "@retroscope/protocol";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Check,
  Circle,
  CircleDashed,
  ExternalLink,
  MessageSquare,
  Pencil,
  Save,
  Send,
  Trash2,
  X,
} from "lucide-react";
import {
  useUpdateActionItem,
  useUpdateActionItemState,
} from "@/hooks/use-sprint";
import { cn } from "@/lib/cn";
import { fmtRelative } from "@/lib/format";
import { FlagCategoryIcon } from "@/components/flags/flag-category-icon";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useAuthStore } from "@/stores/auth-store";

const STATE_META: Record<
  ActionItemState,
  { label: string; icon: React.ComponentType<{ className?: string }>; color: string }
> = {
  open: { label: "Open", icon: Circle, color: "text-muted-foreground" },
  in_progress: {
    label: "In progress",
    icon: CircleDashed,
    color: "text-learning",
  },
  completed: { label: "Completed", icon: Check, color: "text-positive" },
  abandoned: { label: "Abandoned", icon: X, color: "text-destructive" },
};

type Comment = {
  id: string;
  author_name: string;
  text: string;
  created_at: string;
};

const COMMENTS_KEY_PREFIX = "rs_action_comments:";

function readComments(actionItemId: string): Comment[] {
  try {
    const raw = localStorage.getItem(COMMENTS_KEY_PREFIX + actionItemId);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (c): c is Comment =>
        c &&
        typeof c.id === "string" &&
        typeof c.author_name === "string" &&
        typeof c.text === "string" &&
        typeof c.created_at === "string",
    );
  } catch {
    return [];
  }
}

function writeComments(actionItemId: string, comments: Comment[]) {
  try {
    localStorage.setItem(
      COMMENTS_KEY_PREFIX + actionItemId,
      JSON.stringify(comments),
    );
  } catch {
    // Storage full / denied — silently drop. Not critical.
  }
}

function ResolveActions({
  item,
  changeState,
}: {
  item: ActionItem;
  changeState: (s: ActionItemState, note?: string) => Promise<void>;
}) {
  const [resolving, setResolving] = useState(false);
  const [note, setNote] = useState("");

  if (item.state === "completed") {
    return (
      <div className="mt-2">
        <Button
          size="sm"
          variant="outline"
          className="h-6 gap-1 px-2 text-[11px]"
          onClick={() => changeState("open")}
        >
          Reopen
        </Button>
      </div>
    );
  }

  if (resolving) {
    return (
      <div className="mt-2 space-y-2">
        <Input
          placeholder="Resolution note (optional)"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className="h-7 text-xs"
          autoFocus
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              changeState("completed", note.trim() || undefined);
              setResolving(false);
              setNote("");
            }
            if (e.key === "Escape") {
              setResolving(false);
              setNote("");
            }
          }}
        />
        <div className="flex gap-1.5">
          <Button
            size="sm"
            className="h-6 gap-1 px-2 text-[11px]"
            onClick={() => {
              changeState("completed", note.trim() || undefined);
              setResolving(false);
              setNote("");
            }}
          >
            <Check className="h-3 w-3" />
            Confirm
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-6 px-2 text-[11px]"
            onClick={() => { setResolving(false); setNote(""); }}
          >
            Cancel
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-2 flex items-center gap-2">
      <Button
        size="sm"
        variant="outline"
        className="h-6 gap-1 px-2 text-[11px] text-positive border-positive/30 hover:bg-positive/10"
        onClick={() => setResolving(true)}
      >
        <Check className="h-3 w-3" />
        Mark done
      </Button>
      {item.state === "open" && (
        <Button
          size="sm"
          variant="ghost"
          className="h-6 gap-1 px-2 text-[11px] text-muted-foreground"
          onClick={() => changeState("in_progress")}
        >
          Start
        </Button>
      )}
    </div>
  );
}

export function ActionItemList({
  items,
  flags,
}: {
  items: ActionItem[];
  flags?: Flag[];
}) {
  if (items.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-border p-10 text-center">
        <h4 className="font-semibold">No action items yet</h4>
        <p className="mt-1 text-sm text-muted-foreground">
          Turn the discussion into concrete next steps.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {items.map((item) => (
        <ActionItemCard key={item.id} item={item} flags={flags ?? []} />
      ))}
    </div>
  );
}

function ActionItemCard({
  item,
  flags,
}: {
  item: ActionItem;
  flags: Flag[];
}) {
  const meta = STATE_META[item.state];
  const Icon = meta.icon;
  const next: ActionItemState =
    item.state === "open"
      ? "in_progress"
      : item.state === "in_progress"
        ? "completed"
        : "open";
  const updateState = useUpdateActionItemState();
  const update = useUpdateActionItem();
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(item.title);
  const [description, setDescription] = useState(item.description ?? "");
  const [externalRef, setExternalRef] = useState(item.external_ref ?? "");
  const [targets, setTargets] = useState<Set<string>>(
    new Set(item.target_flag_ids),
  );
  const [showComments, setShowComments] = useState(false);

  useEffect(() => {
    // Reset form state whenever item changes from WS updates & we're not editing
    if (!editing) {
      setTitle(item.title);
      setDescription(item.description ?? "");
      setExternalRef(item.external_ref ?? "");
      setTargets(new Set(item.target_flag_ids));
    }
  }, [item, editing]);

  const flagById = new Map(flags.map((f) => [f.id, f]));
  const linkedFlags = item.target_flag_ids
    .map((id) => flagById.get(id))
    .filter((f): f is Flag => !!f);

  async function save() {
    try {
      await update.mutateAsync({
        action_item_id: item.id,
        title: title.trim() || item.title,
        description: description.trim() ? description.trim() : null,
        external_ref: externalRef.trim() ? externalRef.trim() : null,
        target_flag_ids: Array.from(targets),
      });
      setEditing(false);
      toast.success("Action item updated");
    } catch (e) {
      toast.error("Couldn't save", { description: (e as Error).message });
    }
  }

  async function changeState(nextState: ActionItemState, resolutionNote?: string) {
    try {
      const userId = (await import("@/stores/auth-store")).useAuthStore.getState().user?.id ?? null;
      await update.mutateAsync({
        action_item_id: item.id,
        state: nextState,
        completed_at:
          nextState === "completed" ? new Date().toISOString() : null,
        resolved_by: nextState === "completed" ? userId : null,
        resolution_note: resolutionNote ?? null,
      });
    } catch (e) {
      toast.error("Couldn't update state", {
        description: (e as Error).message,
      });
    }
  }

  function toggleTarget(id: string) {
    setTargets((prev) => {
      const copy = new Set(prev);
      if (copy.has(id)) copy.delete(id);
      else copy.add(id);
      return copy;
    });
  }

  return (
    <Card className="p-4">
      <div className="flex items-start gap-3">
        <button
          onClick={() =>
            updateState.mutate({ id: item.id, state: next })
          }
          className={cn(
            "mt-0.5 rounded-full p-1 transition-colors hover:bg-muted",
            meta.color,
          )}
          aria-label={`Set ${next}`}
          disabled={editing}
        >
          <Icon className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1">
          {editing ? (
            <div className="space-y-3">
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Title"
              />
              <Textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={2}
                placeholder="Details…"
              />
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  value={externalRef}
                  onChange={(e) => setExternalRef(e.target.value)}
                  placeholder="External ref (JIRA-123, https://…)"
                />
                <Select
                  value={item.state}
                  onValueChange={(v) => changeState(v as ActionItemState)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="open">Open</SelectItem>
                    <SelectItem value="in_progress">In progress</SelectItem>
                    <SelectItem value="completed">Completed</SelectItem>
                    <SelectItem value="abandoned">Abandoned</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {flags.length > 0 && (
                <div className="space-y-1">
                  <p className="text-xs font-medium text-muted-foreground">
                    Linked flags
                  </p>
                  <div className="max-h-40 space-y-1 overflow-y-auto rounded-lg border border-border p-2 scrollbar-thin">
                    {flags.map((f) => (
                      <button
                        type="button"
                        key={f.id}
                        onClick={() => toggleTarget(f.id)}
                        className={cn(
                          "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors hover:bg-muted",
                          targets.has(f.id) && "bg-primary/10",
                        )}
                      >
                        <FlagCategoryIcon
                          category={f.category}
                          className="h-5 w-5"
                        />
                        <span className="truncate">{f.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  onClick={save}
                  disabled={update.isPending}
                >
                  <Save className="h-3.5 w-3.5" />
                  Save
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setEditing(false)}
                >
                  Cancel
                </Button>
              </div>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <h4
                  className={cn(
                    "font-medium",
                    item.state === "completed" &&
                      "line-through text-muted-foreground",
                  )}
                >
                  {item.title}
                </h4>
                <Badge variant="outline" className="text-[10px]">
                  {meta.label}
                </Badge>
                {item.external_ref && (
                  <a
                    href={
                      item.external_ref.startsWith("http")
                        ? item.external_ref
                        : undefined
                    }
                    target={
                      item.external_ref.startsWith("http") ? "_blank" : undefined
                    }
                    rel="noreferrer"
                    className={cn(
                      "inline-flex items-center gap-1 rounded bg-muted px-1.5 py-0.5 text-[10px] font-mono",
                      item.external_ref.startsWith("http") &&
                        "hover:text-primary",
                    )}
                  >
                    {item.external_ref.startsWith("http") && (
                      <ExternalLink className="h-3 w-3" />
                    )}
                    {item.external_ref.replace(/^https?:\/\//, "").slice(0, 40)}
                  </a>
                )}
              </div>
              {item.description && (
                <p className="mt-1 text-sm text-muted-foreground">
                  {item.description}
                </p>
              )}
              {linkedFlags.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {linkedFlags.map((f) => (
                    <a
                      key={f.id}
                      href={`#flag-${f.id}`}
                      className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-2 py-0.5 text-[11px] transition-colors hover:bg-muted"
                      title={f.label}
                    >
                      <FlagCategoryIcon
                        category={f.category}
                        className="h-4 w-4"
                      />
                      <span className="max-w-[160px] truncate">{f.label}</span>
                    </a>
                  ))}
                </div>
              )}
              {/* Resolution info */}
              {item.state === "completed" && item.resolved_by_name && (
                <p className="mt-1.5 text-xs text-positive/80">
                  Resolved by {item.resolved_by_name}
                  {item.resolution_note && ` — "${item.resolution_note}"`}
                </p>
              )}

              {/* State actions */}
              <ResolveActions item={item} changeState={changeState} />

              <span className="mt-1 text-xs text-muted-foreground/60">
                {fmtRelative(item.created_at)}
                {item.completed_at &&
                  ` · Done ${fmtRelative(item.completed_at)}`}
              </span>
            </>
          )}
        </div>
        {!editing && (
          <div className="flex shrink-0 flex-col gap-1">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setEditing(true)}
              title="Edit"
            >
              <Pencil className="h-3.5 w-3.5" />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setShowComments((v) => !v)}
              title="Comments"
            >
              <MessageSquare className="h-3.5 w-3.5" />
            </Button>
          </div>
        )}
      </div>

      {showComments && !editing && <CommentThread actionItemId={item.id} />}
    </Card>
  );
}

function CommentThread({ actionItemId }: { actionItemId: string }) {
  const [comments, setComments] = useState<Comment[]>(() =>
    readComments(actionItemId),
  );
  const [draft, setDraft] = useState("");
  const user = useAuthStore((s) => s.user);

  function addComment() {
    const text = draft.trim();
    if (!text) return;
    const next: Comment = {
      id:
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      author_name: user?.name ?? user?.email ?? "Teammate",
      text,
      created_at: new Date().toISOString(),
    };
    const updated = [...comments, next];
    setComments(updated);
    writeComments(actionItemId, updated);
    setDraft("");
  }

  function removeComment(id: string) {
    const updated = comments.filter((c) => c.id !== id);
    setComments(updated);
    writeComments(actionItemId, updated);
  }

  return (
    <div className="mt-4 rounded-xl border border-border bg-muted/20 p-3">
      <div className="mb-2 flex items-center gap-2">
        <MessageSquare className="h-3.5 w-3.5 text-muted-foreground" />
        <p className="text-xs font-semibold text-muted-foreground">
          Comments ({comments.length})
        </p>
        <span className="text-[10px] text-muted-foreground/70">
          local-only · for this browser
        </span>
      </div>
      <div className="space-y-2">
        {comments.length === 0 ? (
          <p className="text-xs text-muted-foreground/70">
            No comments yet. Leave a thought for the team.
          </p>
        ) : (
          comments.map((c) => (
            <div
              key={c.id}
              className="group rounded-lg bg-background p-2 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium">{c.author_name}</span>
                <span className="flex items-center gap-1.5">
                  <time className="text-[10px] text-muted-foreground">
                    {fmtRelative(c.created_at)}
                  </time>
                  <button
                    onClick={() => removeComment(c.id)}
                    className="text-muted-foreground opacity-0 transition-opacity hover:text-destructive group-hover:opacity-100"
                    aria-label="Delete comment"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </span>
              </div>
              <p className="mt-1 whitespace-pre-wrap leading-relaxed">
                {c.text}
              </p>
            </div>
          ))
        )}
      </div>
      <form
        className="mt-2 flex items-start gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          addComment();
        }}
      >
        <Textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          rows={2}
          placeholder="Add a comment…"
          className="text-xs"
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
              e.preventDefault();
              addComment();
            }
          }}
        />
        <Button
          type="submit"
          size="sm"
          disabled={!draft.trim()}
          className="shrink-0"
        >
          <Send className="h-3.5 w-3.5" />
          Post
        </Button>
      </form>
    </div>
  );
}
