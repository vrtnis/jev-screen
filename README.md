# Jev’s Screen

Jev found the TypeSafe logo at **(818, 959)** in [the puzzle](puzzle.png). Across four API calls, Jev saw just **7 of 1,449 symbols**.

https://github.com/user-attachments/assets/4cb7886e-fc14-40db-868f-0e17d3c6ecef

[Download ZIP](https://github.com/vrtnis/jev-screen/archive/refs/heads/main.zip) and open `demo/index.html` to try the replay.

Jev’s 12 answers form a shape fingerprint. Local code ranks the board with Tanimoto similarity, a method used in [pharma screening](https://pmc.ncbi.nlm.nih.gov/articles/PMC3962175/). Jev scores the top four and picks the same lead against three lookalikes. Remove the lead and Jev must choose **none**.

## Run it

Replay the recorded decisions with Python 3.13. No key needed.

```sh
python -m pip install -r requirements.txt
python replay.py
```

For a live run, `python screen.py --live` prompts for a TypeSafe key or reads `TYPESAFE_API_KEY`. API charges may apply.
