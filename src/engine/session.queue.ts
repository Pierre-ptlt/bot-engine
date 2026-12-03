import { Injectable } from '@nestjs/common';

/**
 * File d'attente par conversation : les tâches d'une même clé s'exécutent une
 * par une, dans l'ordre d'arrivée ; des clés différentes avancent en parallèle.
 *
 * Principe : pour chaque clé, on garde la promesse de la dernière tâche ; une
 * nouvelle tâche s'enchaîne derrière elle. Limite : en mémoire, donc valable
 * pour un seul processus (avec plusieurs serveurs, il faudrait un verrou
 * partagé, ex. Redis).
 */
@Injectable()
export class SessionQueue {
  private readonly tails = new Map<string, Promise<unknown>>();

  run<T>(key: string, task: () => Promise<T>): Promise<T> {
    const previous = this.tails.get(key) ?? Promise.resolve();
    // La tâche démarre après la précédente, que celle-ci ait réussi ou échoué :
    // une erreur ne bloque pas les messages suivants.
    const current = previous.then(task, task);
    // La file ne retient que l'achèvement, jamais l'erreur (déjà renvoyée à l'appelant).
    const tail = current.catch(() => undefined);
    this.tails.set(key, tail);
    // Plus rien derrière cette tâche : on libère la clé (pas de fuite mémoire).
    void tail.then(() => {
      if (this.tails.get(key) === tail) this.tails.delete(key);
    });
    return current;
  }

  /** Nombre de conversations ayant des tâches en cours ou en attente. */
  get size(): number {
    return this.tails.size;
  }
}
