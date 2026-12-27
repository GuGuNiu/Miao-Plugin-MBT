const Normalize_Matrix = (value, size) => {
  if (!Array.isArray(value) || value.length !== size) return null;
  const matrix = [];
  for (const row of value) {
    if (!Array.isArray(row) || row.length !== size) return null;
    const cells = [];
    for (const cell of row) {
      const number = Number(cell);
      if (!Number.isInteger(number) || number < 0) return null;
      cells.push(number);
    }
    matrix.push(cells);
  }
  return matrix;
};

const Swap_Matrix_Cells = (matrix, first, second) => {
  const [firstRow, firstColumn] = first;
  const [secondRow, secondColumn] = second;
  const temp = matrix[firstRow][firstColumn];
  matrix[firstRow][firstColumn] = matrix[secondRow][secondColumn];
  matrix[secondRow][secondColumn] = temp;
};

const Has_Match_Line = (matrix) => {
  for (let index = 0; index < 3; index += 1) {
    if (matrix[index][0] === matrix[index][1] && matrix[index][1] === matrix[index][2]) return true;
    if (matrix[0][index] === matrix[1][index] && matrix[1][index] === matrix[2][index]) return true;
  }
  return false;
};

const Has_Winlinze_Line = (matrix) => {
  for (let row = 0; row < 5; row += 1) {
    const value = matrix[row][0];
    if (value !== 0 && value === matrix[row][1] && value === matrix[row][2] && value === matrix[row][3] && value === matrix[row][4]) return true;
  }
  for (let column = 0; column < 5; column += 1) {
    const value = matrix[0][column];
    if (value !== 0 && value === matrix[1][column] && value === matrix[2][column] && value === matrix[3][column] && value === matrix[4][column]) return true;
  }
  const main = matrix[0][0];
  if (main !== 0 && main === matrix[1][1] && main === matrix[2][2] && main === matrix[3][3] && main === matrix[4][4]) return true;
  const side = matrix[0][4];
  return side !== 0 && side === matrix[1][3] && side === matrix[2][2] && side === matrix[3][1] && side === matrix[4][0];
};

export function Read_Board_Matrix(source, size) {
  let found = false;
  for (const key of ["ques", "board"]) {
    const value = source?.[key];
    if (!Array.isArray(value)) continue;
    found = true;
    const matrix = Normalize_Matrix(value, size);
    if (matrix) return { ok: true, matrix, field: key };
  }
  return { ok: false, reason: found ? "board_invalid" : "board_missing" };
}

const Match_Step_List = Object.freeze([[0, 1], [1, 0]]);

export function Solve_Match_Board(input) {
  const matrix = Normalize_Matrix(input, 3);
  if (!matrix) return null;
  let total = 0;
  let cells = null;
  for (let row = 0; row < 3; row += 1) {
    for (let column = 0; column < 3; column += 1) {
      for (const [rowStep, columnStep] of Match_Step_List) {
        const otherRow = row + rowStep;
        const otherColumn = column + columnStep;
        if (otherRow > 2 || otherColumn > 2) continue;
        const first = [row, column];
        const second = [otherRow, otherColumn];
        Swap_Matrix_Cells(matrix, first, second);
        const won = Has_Match_Line(matrix);
        Swap_Matrix_Cells(matrix, first, second);
        if (!won) continue;
        total += 1;
        if (!cells) cells = [first, second];
      }
    }
  }
  return cells ? { cells, total } : null;
}

export function Solve_Winlinze_Board(input) {
  const matrix = Normalize_Matrix(input, 5);
  if (!matrix) return null;
  const pieces = [];
  const empties = [];
  for (let row = 0; row < 5; row += 1) {
    for (let column = 0; column < 5; column += 1) {
      if (matrix[row][column] === 0) empties.push([row, column]);
      else pieces.push([row, column]);
    }
  }
  let total = 0;
  let cells = null;
  for (const piece of pieces) {
    for (const empty of empties) {
      Swap_Matrix_Cells(matrix, piece, empty);
      const won = Has_Winlinze_Line(matrix);
      Swap_Matrix_Cells(matrix, piece, empty);
      if (!won) continue;
      total += 1;
      if (!cells) cells = [piece, empty];
    }
  }
  return cells ? { cells, total } : null;
}

export default { Read_Board_Matrix, Solve_Match_Board, Solve_Winlinze_Board };
