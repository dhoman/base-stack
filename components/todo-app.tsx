"use client";

import { useState } from "react";
import { useUser } from "@clerk/nextjs";
import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Plus, Trash2, List, ChevronUp, ChevronDown } from "lucide-react";
import { useCapability } from "@/lib/use-capability";

type ListId = Id<"demo_todo_lists">;
type ItemId = Id<"demo_todo_items">;

export function TodoApp() {
  const { isSignedIn } = useUser();
  // Cosmetic: createTodoList enforces "todos.write" in Convex either way.
  const canWrite = useCapability("todos.write");

  const [selectedListId, setSelectedListId] = useState<ListId | null>(null);
  const [newListTitle, setNewListTitle] = useState("");
  const [newItemTitle, setNewItemTitle] = useState("");
  const [deleteConfirm, setDeleteConfirm] = useState<{
    type: "list" | "item";
    id: ListId | ItemId;
    title: string;
  } | null>(null);

  // Reactive subscriptions — these re-render automatically on any change,
  // including edits from other tabs, devices, or the Clerk webhook.
  const lists = useQuery(api.todos.getTodoLists, isSignedIn ? {} : "skip");

  // Auto-select the first list once lists load and nothing is selected.
  const effectiveSelectedId =
    selectedListId ?? (lists && lists.length > 0 ? lists[0].id : null);
  const selectedList =
    lists?.find((list) => list.id === effectiveSelectedId) ?? null;

  const items = useQuery(
    api.todos.getTodoItems,
    selectedList ? { listId: selectedList.id } : "skip",
  );

  const createTodoList = useMutation(api.todos.createTodoList);
  const deleteTodoList = useMutation(api.todos.deleteTodoList);
  const createTodoItem = useMutation(api.todos.createTodoItem);
  const updateTodoItem = useMutation(api.todos.updateTodoItem);
  const deleteTodoItem = useMutation(api.todos.deleteTodoItem);
  const reorderTodoItem = useMutation(api.todos.reorderTodoItem);

  const createList = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newListTitle.trim()) return;

    try {
      const newList = await createTodoList({ title: newListTitle.trim() });
      setSelectedListId(newList.id);
      setNewListTitle("");
    } catch (error) {
      console.error("Error creating list:", error);
    }
  };

  const deleteList = async (listId: ListId) => {
    try {
      await deleteTodoList({ listId });
      if (effectiveSelectedId === listId) {
        setSelectedListId(null);
      }
      setDeleteConfirm(null);
    } catch (error) {
      console.error("Error deleting list:", error);
    }
  };

  const createItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItemTitle.trim() || !selectedList) return;

    try {
      await createTodoItem({
        listId: selectedList.id,
        title: newItemTitle.trim(),
      });
      setNewItemTitle("");
    } catch (error) {
      console.error("Error creating item:", error);
    }
  };

  const toggleItem = async (item: { id: ItemId; completed: boolean }) => {
    try {
      await updateTodoItem({ itemId: item.id, completed: !item.completed });
    } catch (error) {
      console.error("Error updating item:", error);
    }
  };

  const deleteItem = async (itemId: ItemId) => {
    try {
      await deleteTodoItem({ itemId });
      setDeleteConfirm(null);
    } catch (error) {
      console.error("Error deleting item:", error);
    }
  };

  const handleDeleteClick = (
    type: "list" | "item",
    id: ListId | ItemId,
    title: string,
  ) => {
    setDeleteConfirm({ type, id, title });
  };

  const confirmDelete = () => {
    if (!deleteConfirm) return;

    if (deleteConfirm.type === "list") {
      deleteList(deleteConfirm.id as ListId);
    } else {
      deleteItem(deleteConfirm.id as ItemId);
    }
  };

  const reorderItem = async (itemId: ItemId, direction: "up" | "down") => {
    try {
      await reorderTodoItem({ itemId, direction });
    } catch (error) {
      console.error("Error reordering item:", error);
    }
  };

  if (!isSignedIn) {
    return (
      <div className="text-center py-8">
        <p className="text-muted-foreground">
          Please sign in to manage your todo lists.
        </p>
      </div>
    );
  }

  if (lists === undefined) {
    return (
      <div className="text-center py-8">
        <p className="text-muted-foreground">Loading your lists...</p>
      </div>
    );
  }

  const visibleItems = items ?? [];
  const completedCount = visibleItems.filter((item) => item.completed).length;
  const totalCount = visibleItems.length;

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
      {/* Lists Sidebar */}
      <div className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <List className="h-5 w-5" />
              My Lists
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {canWrite === false ? (
              <p className="text-sm text-muted-foreground">
                You don&apos;t have permission to create lists.
              </p>
            ) : (
              <form onSubmit={createList} className="flex gap-2">
                <Input
                  placeholder="New list name..."
                  value={newListTitle}
                  onChange={(e) => setNewListTitle(e.target.value)}
                  disabled={canWrite !== true}
                />
                <Button
                  type="submit"
                  size="icon"
                  disabled={canWrite !== true}
                  aria-label="Create list"
                >
                  <Plus className="h-4 w-4" />
                </Button>
              </form>
            )}

            <div className="space-y-2">
              {lists.map((list) => (
                <div
                  key={list.id}
                  className={`flex items-center justify-between p-2 rounded cursor-pointer transition-colors ${
                    effectiveSelectedId === list.id
                      ? "bg-primary text-primary-foreground"
                      : "hover:bg-muted"
                  }`}
                  onClick={() => setSelectedListId(list.id)}
                >
                  <span className="truncate">{list.title}</span>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 opacity-50 hover:opacity-100"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteClick("list", list.id, list.title);
                    }}
                  >
                    <Trash2 className="h-3 w-3" />
                  </Button>
                </div>
              ))}

              {lists.length === 0 && (
                <p className="text-sm text-muted-foreground text-center py-4">
                  No lists yet. Create your first list!
                </p>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Todo Items */}
      <div className="md:col-span-2 space-y-4">
        {selectedList ? (
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>{selectedList.title}</CardTitle>
                <Badge variant="secondary">
                  {completedCount} / {totalCount} completed
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={createItem} className="flex gap-2">
                <Input
                  placeholder="Add a new task..."
                  value={newItemTitle}
                  onChange={(e) => setNewItemTitle(e.target.value)}
                />
                <Button type="submit">Add</Button>
              </form>

              <div className="space-y-2">
                {visibleItems.map((item, index) => (
                  <div
                    key={item.id}
                    className="flex items-center gap-3 p-3 border rounded-lg"
                  >
                    <Checkbox
                      checked={item.completed}
                      onCheckedChange={() => toggleItem(item)}
                    />
                    <span
                      className={`flex-1 ${
                        item.completed
                          ? "line-through text-muted-foreground"
                          : ""
                      }`}
                    >
                      {item.title}
                    </span>

                    {/* Reorder buttons */}
                    <div className="flex flex-col">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-4 w-4 p-0"
                        onClick={() => reorderItem(item.id, "up")}
                        disabled={index === 0}
                      >
                        <ChevronUp className="h-3 w-3" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-4 w-4 p-0"
                        onClick={() => reorderItem(item.id, "down")}
                        disabled={index === visibleItems.length - 1}
                      >
                        <ChevronDown className="h-3 w-3" />
                      </Button>
                    </div>

                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6 text-destructive"
                      onClick={() => handleDeleteClick("item", item.id, item.title)}
                    >
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </div>
                ))}

                {visibleItems.length === 0 && (
                  <p className="text-sm text-muted-foreground text-center py-8">
                    No tasks yet. Add your first task above!
                  </p>
                )}
              </div>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardContent className="text-center py-8">
              <p className="text-muted-foreground">
                {lists.length === 0
                  ? "Create your first list to get started!"
                  : "Select a list to view its tasks."}
              </p>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Delete Confirmation Dialog */}
      {deleteConfirm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <Card className="w-full max-w-md mx-4">
            <CardHeader>
              <CardTitle>Confirm Delete</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Are you sure you want to delete{" "}
                <span className="font-medium">
                  &quot;{deleteConfirm.title}&quot;
                </span>
                ?
                {deleteConfirm.type === "list" && (
                  <span className="block mt-1 text-destructive">
                    This will also delete all items in this list.
                  </span>
                )}
              </p>
              <div className="flex gap-2 justify-end">
                <Button
                  variant="outline"
                  onClick={() => setDeleteConfirm(null)}
                >
                  Cancel
                </Button>
                <Button variant="destructive" onClick={confirmDelete}>
                  Delete
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
