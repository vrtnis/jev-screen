# Jev’s Screen

Jev found the [TypeSafe logo](puzzle.png) at **(818, 959)** in four API calls. It saw just **7 of 1,449** symbols.

[Watch the 28-second demo](https://raw.githubusercontent.com/vrtnis/jev-screen/main/demo/jev-screen.mp4) · [Download the interactive replay](https://github.com/vrtnis/jev-screen/raw/refs/heads/main/demo/index.html)

Jev’s 12 answers about the logo form a fingerprint. Local code ranks the board with Tanimoto similarity, a method used in [pharma screening](https://pmc.ncbi.nlm.nih.gov/articles/PMC3962175/). Jev scores the top four, then has to pick its lead again alongside three lookalikes. Remove the lead and Jev must choose **none**.

## Run it

With Python 3.13, replay the recorded decisions offline.

```sh
python -m pip install -r requirements.txt
python replay.py
```

For a live run, `python screen.py --live` prompts for a TypeSafe key or reads `TYPESAFE_API_KEY`. API charges may apply.
