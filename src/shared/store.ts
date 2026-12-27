export interface Stored {
  id: string
  createdAt: string
  updatedAt: string
}

export interface CollectionStore<Item, Input> {
  list(): Promise<Item[]>
  create(input: Input): Promise<Item>
  update(id: string, input: Input): Promise<Item>
  remove(id: string): Promise<void>
}
