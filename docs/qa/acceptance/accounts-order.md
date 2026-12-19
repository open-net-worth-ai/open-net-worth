# Acceptance — Sort, group and reorder accounts

The sort icon sits in the net worth header. Same control on desktop (popover) and phone widths (bottom sheet in the accounts sheet).

- **A1** GIVEN a book nobody has arranged, WHEN I open Accounts, THEN the list is as it was before
  and the sort icon's tooltip says "My order".
- **A2** GIVEN the menu, WHEN I pick Name or Balance, THEN accounts sort inside each type, the menu
  closes and the icon's tooltip names the sort.
- **A3** GIVEN a custom order and sort Name, WHEN I pick My order, THEN my custom order is back.
- **B1** GIVEN two same-type accounts at one institution, WHEN I turn Group by institution off, THEN
  each has its own row with the institution in the line below; on again, they fold.
- **C1** GIVEN Reorder, WHEN I drag a row by its handle, THEN it moves inside its type and is saved
  without pressing Done; a reload shows the same order.
- **C2** GIVEN Reorder with grouping on, WHEN I drag an institution, THEN all its accounts move; WHEN I
  open it, THEN I can reorder them inside.
- **C3** GIVEN a focused handle, WHEN I press arrow up or down, THEN the row moves one place, keeps
  focus, and the move is announced.
- **C4** GIVEN the save fails, THEN the row goes back and a message says so.
- **D1** GIVEN a server without arrangements, THEN the plain list shows and there is no sort icon.
- **E1** GIVEN an order set on the web, WHEN I open Accounts on the iPhone, THEN it is the same, and an
  order set there shows on the web.
