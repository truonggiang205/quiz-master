/** In-memory stand-in for `repo.createQueryBuilder().relation(Entity, relation).of(ownerId).add/remove(memberId)`. */
export function createFakeRelationBuilder(findOwner: (id: string) => any) {
  return () => ({
    relation: (_entity: unknown, relation: string) => ({
      of: (ownerId: string) => {
        const owner = findOwner(ownerId);
        const members = (): { id: string }[] => owner[relation] ?? [];
        return {
          add: async (memberId: string) => { owner[relation] = [...members(), { id: memberId }]; },
          remove: async (memberId: string) => { owner[relation] = members().filter((member) => member.id !== memberId); },
        };
      },
    }),
  });
}
