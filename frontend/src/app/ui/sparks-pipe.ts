import { Pipe, PipeTransform } from '@angular/core';

@Pipe({ name: 'sparks' })
export class SparksPipe implements PipeTransform {
  transform(amount: number): string {
    return `${amount} ${amount === 1 ? 'Spark' : 'Sparks'}`;
  }
}
