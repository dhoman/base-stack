"use client";

import { useState, useEffect, useCallback } from "react";
import { useUser } from "@clerk/nextjs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { TodoList, TodoItem } from "@/lib/types";
import { todoService } from "@/lib/todo-service";
import { Plus, Trash2, List, ChevronUp, ChevronDown } from "lucide-react";

export function TodoApp() {
  const { user, isSignedIn } = useUser();
  const [lists, setLists] = useState<TodoList[]>([]);
  const [selectedList, setSelectedList] = useState<TodoList | null>(null);
  const [items, setItems] = useState<TodoItem[]>([]);
  const [newListTitle, setNewListTitle] = useState("");
  const [newItemTitle, setNewItemTitle] = useState("");
  const [loading, setLoading] = useState(true);
  const [deleteConfirm, setDeleteConfirm] = useState<{
    type: 'list' | 'item';
    id: string;
    title: string;
  } | null>(null);

  const loadLists = useCallback(async () => {
    try {
      const data = await todoService.getTodoLists();
      setLists(data);
      
      // Auto-select first list if none selected
      if (data.length > 0 && !selectedList) {
        setSelectedList(data[0]);
      }
    } catch (error) {
      console.error("Error loading lists:", error);
    }
  }, [selectedList]);

  const initializeUser = useCallback(async () => {
    try {
      // Ensure user profile exists
      await todoService.ensureProfile(
        user!.emailAddresses[0]?.emailAddress || "",
        user!.firstName || undefined
      );
      
      await loadLists();
    } catch (error) {
      console.error("Error initializing user:", error);
    } finally {
      setLoading(false);
    }
  }, [user, loadLists]);

  useEffect(() => {
    if (isSignedIn && user) {
      initializeUser();
    }
  }, [isSignedIn, user, initializeUser]);

  useEffect(() => {
    if (selectedList) {
      loadItems(selectedList.id);
    }
  }, [selectedList]);

  const loadItems = async (listId: string) => {
    try {
      const data = await todoService.getTodoItems(listId);
      setItems(data);
    } catch (error) {
      console.error("Error loading items:", error);
    }
  };

  const createList = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newListTitle.trim()) return;

    try {
      const newList = await todoService.createTodoList(newListTitle.trim());
      setLists(prev => [newList, ...prev]);
      setSelectedList(newList);
      setNewListTitle("");
    } catch (error) {
      console.error("Error creating list:", error);
    }
  };

  const deleteList = async (listId: string) => {
    try {
      await todoService.deleteTodoList(listId);
      setLists(prev => prev.filter(list => list.id !== listId));
      
      if (selectedList?.id === listId) {
        const remainingLists = lists.filter(list => list.id !== listId);
        setSelectedList(remainingLists.length > 0 ? remainingLists[0] : null);
        setItems([]);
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
      const newItem = await todoService.createTodoItem(selectedList.id, newItemTitle.trim());
      setItems(prev => [...prev, newItem]);
      setNewItemTitle("");
    } catch (error) {
      console.error("Error creating item:", error);
    }
  };

  const toggleItem = async (item: TodoItem) => {
    try {
      const updated = await todoService.updateTodoItem(item.id, {
        completed: !item.completed
      });
      setItems(prev => prev.map(i => i.id === item.id ? updated : i));
    } catch (error) {
      console.error("Error updating item:", error);
    }
  };

  const deleteItem = async (itemId: string) => {
    try {
      await todoService.deleteTodoItem(itemId);
      setItems(prev => prev.filter(item => item.id !== itemId));
      setDeleteConfirm(null);
    } catch (error) {
      console.error("Error deleting item:", error);
    }
  };

  const handleDeleteClick = (type: 'list' | 'item', id: string, title: string) => {
    setDeleteConfirm({ type, id, title });
  };

  const confirmDelete = () => {
    if (!deleteConfirm) return;
    
    if (deleteConfirm.type === 'list') {
      deleteList(deleteConfirm.id);
    } else {
      deleteItem(deleteConfirm.id);
    }
  };

  const reorderItem = async (itemId: string, direction: 'up' | 'down') => {
    if (!selectedList) return;

    try {
      await todoService.reorderTodoItem(itemId, direction);
      // Reload items to get updated order
      await loadItems(selectedList.id);
    } catch (error) {
      console.error("Error reordering item:", error);
    }
  };

  if (!isSignedIn) {
    return (
      <div className="text-center py-8">
        <p className="text-muted-foreground">Please sign in to manage your todo lists.</p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="text-center py-8">
        <p className="text-muted-foreground">Loading your lists...</p>
      </div>
    );
  }

  const completedCount = items.filter(item => item.completed).length;
  const totalCount = items.length;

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
            <form onSubmit={createList} className="flex gap-2">
              <Input
                placeholder="New list name..."
                value={newListTitle}
                onChange={(e) => setNewListTitle(e.target.value)}
              />
              <Button type="submit" size="icon">
                <Plus className="h-4 w-4" />
              </Button>
            </form>
            
            <div className="space-y-2">
              {lists.map((list) => (
                <div
                  key={list.id}
                  className={`flex items-center justify-between p-2 rounded cursor-pointer transition-colors ${
                    selectedList?.id === list.id
                      ? "bg-primary text-primary-foreground"
                      : "hover:bg-muted"
                  }`}
                  onClick={() => setSelectedList(list)}
                >
                  <span className="truncate">{list.title}</span>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 opacity-50 hover:opacity-100"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteClick('list', list.id, list.title);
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
                {items.map((item, index) => (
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
                        onClick={() => reorderItem(item.id, 'up')}
                        disabled={index === 0}
                      >
                        <ChevronUp className="h-3 w-3" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-4 w-4 p-0"
                        onClick={() => reorderItem(item.id, 'down')}
                        disabled={index === items.length - 1}
                      >
                        <ChevronDown className="h-3 w-3" />
                      </Button>
                    </div>

                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6 text-destructive"
                      onClick={() => handleDeleteClick('item', item.id, item.title)}
                    >
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </div>
                ))}

                {items.length === 0 && (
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
                <span className="font-medium">&quot;{deleteConfirm.title}&quot;</span>?
                {deleteConfirm.type === 'list' && (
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
                <Button
                  variant="destructive"
                  onClick={confirmDelete}
                >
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